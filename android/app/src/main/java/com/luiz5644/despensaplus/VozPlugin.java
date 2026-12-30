package com.luiz5644.despensaplus;

import android.Manifest;
import android.content.Intent;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import com.getcapacitor.JSObject;
import com.getcapacitor.JSArray;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.PermissionState;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;

@CapacitorPlugin(name = "Voz", permissions = {
    @Permission(alias = "microfone", strings = { Manifest.permission.RECORD_AUDIO })
})
public class VozPlugin extends Plugin {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private SpeechRecognizer recognizer;
    private boolean ativo = false;
    private int falhas = 0;
    private ArrayList<String> produtos = new ArrayList<>();

    @PluginMethod
    public void iniciar(PluginCall call) {
        if (getPermissionState("microfone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microfone", call, "permissaoMicrofone");
            return;
        }
        iniciarComPermissao(call);
    }

    @PermissionCallback
    private void permissaoMicrofone(PluginCall call) {
        if (getPermissionState("microfone") != PermissionState.GRANTED) {
            call.reject("Permissão de microfone negada.");
            return;
        }
        iniciarComPermissao(call);
    }

    private void iniciarComPermissao(PluginCall call) {
        handler.post(() -> {
            if (!SpeechRecognizer.isRecognitionAvailable(getContext())) {
                call.reject("Reconhecimento de fala indisponível neste aparelho.");
                return;
            }
            encerrar();
            try {
                produtos = new ArrayList<>();
                JSArray nomes = call.getArray("produtos");
                if (nomes != null) {
                    for (int i = 0; i < Math.min(nomes.length(), 100); i++) {
                        String nome = nomes.optString(i, "").trim();
                        if (!nome.isEmpty()) produtos.add(nome);
                    }
                }
                if (Build.VERSION.SDK_INT >= 31 &&
                    SpeechRecognizer.isOnDeviceRecognitionAvailable(getContext())) {
                    recognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(getContext());
                } else {
                    recognizer = SpeechRecognizer.createSpeechRecognizer(getContext());
                }
                recognizer.setRecognitionListener(new RecognitionListener() {
                    public void onReadyForSpeech(android.os.Bundle params) { emitir("ouvindo", ""); }
                    public void onBeginningOfSpeech() {}
                    public void onRmsChanged(float rms) {}
                    public void onBufferReceived(byte[] buffer) {}
                    public void onEndOfSpeech() {}
                    public void onPartialResults(android.os.Bundle results) {
                        emitir("parcial", primeiro(results));
                    }
                    public void onResults(android.os.Bundle results) {
                        if (!ativo) return;
                        falhas = 0;
                        ArrayList<String> frases = results == null ? null :
                            results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                        JSObject dados = new JSObject();
                        dados.put("tipo", "resultado");
                        dados.put("texto", primeiro(results));
                        dados.put("alternativas", new JSArray(frases == null ? new ArrayList<String>() : frases));
                        notifyListeners("voz", dados);
                        retomar(250);
                    }
                    public void onError(int error) {
                        if (!ativo) return;
                        if (error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS ||
                            error == SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED ||
                            error == SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE) {
                            falhar("Reconhecimento de fala indisponível ou sem permissão.");
                            return;
                        }
                        if (error != SpeechRecognizer.ERROR_NO_MATCH &&
                            error != SpeechRecognizer.ERROR_SPEECH_TIMEOUT) falhas++;
                        if (falhas >= 4) {
                            falhar("Não foi possível continuar ouvindo. Tente novamente.");
                        } else {
                            retomar(600 + falhas * 500);
                        }
                    }
                    public void onEvent(int eventType, android.os.Bundle params) {}
                });
                ativo = true;
                falhas = 0;
                escutar();
                call.resolve();
            } catch (RuntimeException e) {
                encerrar();
                call.reject("Não foi possível iniciar o reconhecimento de fala.");
            }
        });
    }

    private String primeiro(android.os.Bundle dados) {
        ArrayList<String> frases = dados == null ? null :
            dados.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        return frases == null || frases.isEmpty() ? "" : frases.get(0);
    }

    private void emitir(String tipo, String texto) {
        JSObject dados = new JSObject();
        dados.put("tipo", tipo);
        dados.put("texto", texto);
        notifyListeners("voz", dados);
    }

    private void escutar() {
        if (!ativo || recognizer == null) return;
        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "pt-BR");
        intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5);
        if (Build.VERSION.SDK_INT >= 33 && !produtos.isEmpty()) {
            intent.putStringArrayListExtra(RecognizerIntent.EXTRA_BIASING_STRINGS, produtos);
        }
        recognizer.startListening(intent);
    }

    private void retomar(int atraso) {
        handler.postDelayed(() -> {
            try { escutar(); }
            catch (RuntimeException e) { falhar("Não foi possível retomar a escuta."); }
        }, atraso);
    }

    private void falhar(String mensagem) {
        encerrar();
        emitir("erro", mensagem);
    }

    private void encerrar() {
        ativo = false;
        handler.removeCallbacksAndMessages(null);
        if (recognizer != null) {
            recognizer.cancel();
            recognizer.destroy();
            recognizer = null;
        }
    }

    @PluginMethod
    public void parar(PluginCall call) {
        handler.post(() -> { encerrar(); call.resolve(); });
    }

    @Override
    protected void handleOnPause() {
        if (ativo) {
            encerrar();
            emitir("parou", "");
        }
    }

    @Override
    protected void handleOnDestroy() {
        encerrar();
    }
}
