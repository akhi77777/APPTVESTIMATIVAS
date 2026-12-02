package br.com.camatti.loterias;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Abre o painel automaticamente quando a TV / TV Box liga ou quando o app é atualizado. */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        String acao = intent != null ? intent.getAction() : null;
        if (acao == null) return;
        // ligou a TV, ou o app acabou de ser atualizado: abre o painel de novo
        if (Intent.ACTION_BOOT_COMPLETED.equals(acao) || acao.endsWith("QUICKBOOT_POWERON")
                || Intent.ACTION_MY_PACKAGE_REPLACED.equals(acao) || Intent.ACTION_USER_PRESENT.equals(acao)) {
            // o serviço abre de novo alguns segundos depois, caso a tela inicial da TV cubra o painel,
            // e continua rodando para trazer o painel de volta quando a TV sai do modo de espera
            ServicoPainel.iniciar(context, true);
            if (MainActivity.naTela) return;
            Intent abrir = new Intent(context, MainActivity.class);
            abrir.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try {
                context.startActivity(abrir);
            } catch (Exception ignorado) {
                // Android 10+ sem a permissão "sobrepor a outros apps": o sistema bloqueia.
            }
        }
    }
}
