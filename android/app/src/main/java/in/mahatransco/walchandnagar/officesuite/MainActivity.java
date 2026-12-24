package in.mahatransco.walchandnagar.officesuite;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(ImprestPrintPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
