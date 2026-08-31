package app.trippy.mobile;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Registered before super.onCreate, which is where BridgeActivity
        // builds the bridge and its local server.
        bridgeBuilder.setRouteProcessor(new NextExportRouteProcessor(this));
        super.onCreate(savedInstanceState);
    }
}
