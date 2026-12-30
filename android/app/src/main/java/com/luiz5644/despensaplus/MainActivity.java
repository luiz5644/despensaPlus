package com.luiz5644.despensaplus;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(android.os.Bundle savedInstanceState) {
        registerPlugin(VozPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
