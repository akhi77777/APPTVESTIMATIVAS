package br.com.camatti.loterias;

import android.app.Activity;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.webkit.JavascriptInterface;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.TextView;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashMap;
import java.util.Map;

/**
 * Tela cheia com o painel de resultados.
 *
 * O painel (pasta /web) é servido de dentro do próprio app no endereço
 * https://app.local/. Os pedidos para https://app.local/proxy?u=URL são
 * feitos pelo Android diretamente na Caixa — assim não existe bloqueio de
 * CORS e não é preciso nenhum servidor intermediário (Google, site etc).
 */
public class MainActivity extends Activity {

    private static final String HOST = "app.local";
    private static final String INICIO = "https://" + HOST + "/index.html";
    private static final String USER_AGENT =
            "Mozilla/5.0 (Linux; Android 10; TV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

    private static final long VERIFICAR_A_CADA_MS = 60L * 60L * 1000L; // 1 hora

    private WebView web;
    private long ultimoVoltar = 0;
    private final Handler handler = new Handler();
    private AtualizadorPainel atualizador;
    private volatile File pastaWeb;          // versão baixada em uso (null = a do APK)
    private volatile boolean painelOk = false;
    private String versaoCarregada;

    private final AtualizadorPainel.Ouvinte ouvinte = new AtualizadorPainel.Ouvinte() {
        public void novaVersao(final File pasta, String versao) {
            runOnUiThread(new Runnable() {
                public void run() {
                    pastaWeb = pasta;
                    carregar();
                    Toast.makeText(MainActivity.this, "Painel atualizado", Toast.LENGTH_SHORT).show();
                }
            });
        }
    };

    private final Runnable verificacaoPeriodica = new Runnable() {
        public void run() {
            atualizador.verificar(ouvinte);
            handler.postDelayed(this, VERIFICAR_A_CADA_MS);
        }
    };

    /** Se a versão baixada não abrir direito em 60 s, volta para a anterior. */
    private final Runnable vigia = new Runnable() {
        public void run() {
            if (!painelOk && versaoCarregada != null && versaoCarregada.equals(atualizador.versaoAtiva())) {
                atualizador.marcarRuim(versaoCarregada);
                pastaWeb = atualizador.pastaAtiva();
                carregar();
            }
        }
    };

    /** Chamado pelo painel (JavaScript) quando abriu sem erro. */
    private class Ponte {
        @JavascriptInterface
        public void painelOk() { painelOk = true; }
    }

    private void carregar() {
        if (web == null) return;
        painelOk = false;
        handler.removeCallbacks(vigia);
        versaoCarregada = pastaWeb != null ? atualizador.versaoAtiva() : null;
        web.loadUrl(INICIO);
        if (versaoCarregada != null) handler.postDelayed(vigia, 60000);
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                | WindowManager.LayoutParams.FLAG_FULLSCREEN);
        atualizador = new AtualizadorPainel(this, BuildConfig.REPO);
        pastaWeb = atualizador.pastaAtiva();
        criarWebView();
        handler.postDelayed(verificacaoPeriodica, 20000); // 1ª verificação 20 s depois de abrir
    }

    private void criarWebView() {
        try {
            web = new WebView(this);
        } catch (Throwable t) {
            TextView erro = new TextView(this);
            erro.setText("Este aparelho está sem o componente \"Android System WebView\".\n"
                    + "Instale ou atualize o Android System WebView pela loja e abra o app de novo.");
            erro.setTextSize(24);
            erro.setTextColor(Color.WHITE);
            erro.setBackgroundColor(Color.rgb(2, 67, 161));
            erro.setPadding(60, 60, 60, 60);
            setContentView(erro);
            return;
        }
        web.setBackgroundColor(Color.rgb(2, 67, 161));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setTextZoom(100);
        s.setMediaPlaybackRequiresUserGesture(false);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.setFocusable(true);
        web.setFocusableInTouchMode(true);
        web.setWebViewClient(new Cliente());
        web.addJavascriptInterface(new Ponte(), "AppTV");
        setContentView(web);
        web.requestFocus();
        carregar();
    }

    /* ------------------------------------------------------------------ */

    private class Cliente extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri u = request.getUrl();
            if (u == null || !HOST.equals(u.getHost())) return null;
            String caminho = u.getPath() == null ? "/" : u.getPath();
            if ("/proxy".equals(caminho)) return proxy(u.getQueryParameter("u"));
            return arquivo(caminho);
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, String url) {
            // Não deixa o painel navegar para fora do app
            return url == null || !url.startsWith("https://" + HOST + "/");
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            // O motor da página travou/fechou (falta de memória na TV): recria tudo
            try {
                if (web != null) {
                    ((android.view.ViewGroup) web.getParent()).removeView(web);
                    web.destroy();
                }
            } catch (Exception ignorado) { }
            web = null;
            criarWebView();
            return true;
        }
    }

    /** Entrega os arquivos do painel (pasta /web, empacotada como assets). */
    private WebResourceResponse arquivo(String caminho) {
        String nome = caminho.startsWith("/") ? caminho.substring(1) : caminho;
        if (nome.length() == 0) nome = "index.html";
        Map<String, String> cab = new HashMap<String, String>();
        cab.put("Cache-Control", "no-cache");
        try {
            File pasta = pastaWeb;
            if (pasta != null && nome.indexOf("..") < 0) {
                File f = new File(pasta, nome);
                if (f.isFile()) return new WebResourceResponse(tipo(nome), "UTF-8", 200, "OK", cab, new FileInputStream(f));
            }
            InputStream in = getAssets().open(nome);
            return new WebResourceResponse(tipo(nome), "UTF-8", 200, "OK", cab, in);
        } catch (Exception e) {
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", cab,
                    new ByteArrayInputStream(new byte[0]));
        }
    }

    private static String tipo(String nome) {
        String n = nome.toLowerCase();
        if (n.endsWith(".html") || n.endsWith(".htm")) return "text/html";
        if (n.endsWith(".js")) return "application/javascript";
        if (n.endsWith(".css")) return "text/css";
        if (n.endsWith(".png")) return "image/png";
        if (n.endsWith(".jpg") || n.endsWith(".jpeg")) return "image/jpeg";
        if (n.endsWith(".svg")) return "image/svg+xml";
        if (n.endsWith(".json")) return "application/json";
        if (n.endsWith(".woff2")) return "font/woff2";
        if (n.endsWith(".ttf")) return "font/ttf";
        return "application/octet-stream";
    }

    /** Busca a URL pedida pelo painel direto da internet (sem CORS). */
    private WebResourceResponse proxy(String alvo) {
        Map<String, String> cab = new HashMap<String, String>();
        cab.put("Cache-Control", "no-cache");
        cab.put("Access-Control-Allow-Origin", "*");
        HttpURLConnection c = null;
        try {
            if (alvo == null || !(alvo.startsWith("https://") || alvo.startsWith("http://"))) {
                return resposta(400, "Bad Request", cab, "{\"erro\":\"url invalida\"}");
            }
            c = (HttpURLConnection) new URL(alvo).openConnection();
            c.setConnectTimeout(12000);
            c.setReadTimeout(18000);
            c.setUseCaches(false);
            c.setInstanceFollowRedirects(true);
            c.setRequestProperty("User-Agent", USER_AGENT);
            c.setRequestProperty("Accept", "application/json, text/plain, */*");
            c.setRequestProperty("Accept-Language", "pt-BR,pt;q=0.9");
            c.setRequestProperty("Cache-Control", "no-cache");
            c.setRequestProperty("Pragma", "no-cache");
            int codigo = c.getResponseCode();
            InputStream in = codigo >= 400 ? c.getErrorStream() : c.getInputStream();
            byte[] corpo = ler(in);
            if (codigo < 200 || codigo > 599 || (codigo >= 300 && codigo < 400)) codigo = 502;
            String motivo = c.getResponseMessage();
            if (motivo == null || motivo.trim().length() == 0) motivo = codigo < 400 ? "OK" : "Erro";
            return new WebResourceResponse("application/json", "UTF-8", codigo, motivo, cab,
                    new ByteArrayInputStream(corpo));
        } catch (Exception e) {
            return resposta(502, "Bad Gateway", cab, "{\"erro\":\"" + e.getClass().getSimpleName() + "\"}");
        } finally {
            if (c != null) c.disconnect();
        }
    }

    private static WebResourceResponse resposta(int codigo, String motivo, Map<String, String> cab, String corpo) {
        try {
            return new WebResourceResponse("application/json", "UTF-8", codigo, motivo, cab,
                    new ByteArrayInputStream(corpo.getBytes("UTF-8")));
        } catch (Exception e) {
            return null;
        }
    }

    private static byte[] ler(InputStream in) throws Exception {
        if (in == null) return new byte[0];
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        try {
            while ((n = in.read(buf)) != -1) out.write(buf, 0, n);
        } finally {
            in.close();
        }
        return out.toByteArray();
    }

    /* ------------------------------------------------------------------ */
    /* Controle remoto: OK = atualizar agora | MENU = recarregar painel   */
    /* VOLTAR duas vezes = sair                                           */

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (web != null && (keyCode == KeyEvent.KEYCODE_DPAD_CENTER || keyCode == KeyEvent.KEYCODE_ENTER
                || keyCode == KeyEvent.KEYCODE_NUMPAD_ENTER)) {
            web.evaluateJavascript("window.forceRefresh && window.forceRefresh();", null);
            return true;
        }
        if (web != null && (keyCode == KeyEvent.KEYCODE_MENU || keyCode == KeyEvent.KEYCODE_PROG_RED)) {
            atualizador.verificar(ouvinte);
            carregar();
            Toast.makeText(this, "Recarregando e procurando atualização...", Toast.LENGTH_SHORT).show();
            return true;
        }
        if (keyCode == KeyEvent.KEYCODE_BACK) {
            long agora = System.currentTimeMillis();
            if (agora - ultimoVoltar < 2500) {
                finish();
            } else {
                ultimoVoltar = agora;
                Toast.makeText(this, "Aperte VOLTAR de novo para sair", Toast.LENGTH_SHORT).show();
            }
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) esconderBarras();
    }

    @SuppressWarnings("deprecation")
    private void esconderBarras() {
        View d = getWindow().getDecorView();
        int flags = View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_FULLSCREEN;
        if (Build.VERSION.SDK_INT >= 19) flags |= View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY;
        d.setSystemUiVisibility(flags);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) {
            web.onResume();
            web.resumeTimers();
        }
    }

    @Override
    protected void onPause() {
        // Não pausa os timers: o painel continua atualizando mesmo sem foco
        if (web != null) web.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        if (web != null) web.destroy();
        super.onDestroy();
    }
}
