package br.com.camatti.loterias;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Baixa a versão mais nova da pasta /web direto do repositório no GitHub
 * e guarda uma cópia na TV. Se a internet cair, continua usando a última
 * cópia baixada; se não houver nenhuma, usa a que veio dentro do APK.
 */
class AtualizadorPainel {

    interface Ouvinte { void novaVersao(File pasta, String versao); }

    private static final String PREFS = "painel";
    private final Context ctx;
    private final String repo;
    private volatile boolean rodando = false;

    AtualizadorPainel(Context ctx, String repo) {
        this.ctx = ctx.getApplicationContext();
        this.repo = repo;
    }

    private String urlLista() { return "https://api.github.com/repos/" + repo + "/contents/web?ref=main"; }

    private String urlArquivo(String sha) { return "https://api.github.com/repos/" + repo + "/git/blobs/" + sha; }

    private SharedPreferences prefs() { return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }

    /** Pasta da versão baixada que está em uso (ou null = usar a do APK). */
    File pastaAtiva() {
        String v = prefs().getString("versao", null);
        if (v == null || v.equals(prefs().getString("ruim", ""))) return null;
        File d = new File(ctx.getFilesDir(), "web_" + v);
        return new File(d, "index.html").exists() ? d : null;
    }

    String versaoAtiva() { return prefs().getString("versao", null); }

    /** Marca a versão atual como defeituosa e volta para a anterior/APK. */
    void marcarRuim(String versao) {
        SharedPreferences.Editor e = prefs().edit();
        e.putString("ruim", versao);
        String anterior = prefs().getString("anterior", null);
        if (anterior != null && new File(new File(ctx.getFilesDir(), "web_" + anterior), "index.html").exists()) {
            e.putString("versao", anterior);
        } else {
            e.remove("versao");
        }
        e.apply();
    }

    void verificar(final Ouvinte ouvinte) {
        if (rodando || repo == null || repo.length() == 0) return;
        rodando = true;
        new Thread(new Runnable() {
            public void run() {
                try { verificarAgora(ouvinte); } catch (Throwable ignorado) { } finally { rodando = false; }
            }
        }, "atualizador-painel").start();
    }

    private void verificarAgora(Ouvinte ouvinte) throws Exception {
        byte[] lista = baixar(urlLista(), "application/vnd.github+json");
        JSONArray arr = new JSONArray(new String(lista, "UTF-8"));
        List<String[]> arquivos = new ArrayList<String[]>();
        List<String> chave = new ArrayList<String>();
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.getJSONObject(i);
            if (!"file".equals(o.optString("type"))) continue;
            String nome = o.getString("name"), sha = o.getString("sha");
            if (nome.indexOf('/') >= 0 || nome.startsWith(".")) continue;
            arquivos.add(new String[]{nome, sha});
            chave.add(nome + ":" + sha);
        }
        boolean temIndex = false, temApp = false;
        for (String[] a : arquivos) { if ("index.html".equals(a[0])) temIndex = true; if ("app.js".equals(a[0])) temApp = true; }
        if (!temIndex || !temApp) return;

        Collections.sort(chave);
        StringBuilder sb = new StringBuilder();
        for (String c : chave) sb.append(c).append('\n');
        String versao = hex(MessageDigest.getInstance("SHA-1").digest(sb.toString().getBytes("UTF-8"))).substring(0, 12);

        if (versao.equals(prefs().getString("versao", "")) || versao.equals(prefs().getString("ruim", ""))) return;

        File base = ctx.getFilesDir();
        File tmp = new File(base, "web_tmp");
        apagar(tmp);
        if (!tmp.mkdirs()) return;
        for (String[] a : arquivos) {
            byte[] dados = baixar(urlArquivo(a[1]), "application/vnd.github.raw");
            if (!a[1].equals(shaGit(dados))) { apagar(tmp); return; } // arquivo incompleto: tenta depois
            FileOutputStream out = new FileOutputStream(new File(tmp, a[0]));
            try { out.write(dados); } finally { out.close(); }
        }
        File destino = new File(base, "web_" + versao);
        apagar(destino);
        if (!tmp.renameTo(destino)) { apagar(tmp); return; }

        String atual = prefs().getString("versao", null);
        prefs().edit().putString("anterior", atual).putString("versao", versao).apply();

        // limpa versões velhas (mantém a nova e a anterior, como reserva)
        File[] todas = base.listFiles();
        if (todas != null) for (File f : todas) {
            String n = f.getName();
            if (n.startsWith("web_") && !n.equals("web_" + versao) && (atual == null || !n.equals("web_" + atual))) apagar(f);
        }
        ouvinte.novaVersao(destino, versao);
    }

    private static byte[] baixar(String endereco, String accept) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(endereco).openConnection();
        try {
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            c.setUseCaches(false);
            c.setRequestProperty("User-Agent", "CamattiLoterias-TV");
            c.setRequestProperty("Accept", accept);
            if (c.getResponseCode() != 200) throw new Exception("HTTP " + c.getResponseCode());
            InputStream in = c.getInputStream();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            try { while ((n = in.read(buf)) != -1) out.write(buf, 0, n); } finally { in.close(); }
            return out.toByteArray();
        } finally {
            c.disconnect();
        }
    }

    private static String shaGit(byte[] dados) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-1");
        md.update(("blob " + dados.length + "\0").getBytes("UTF-8"));
        md.update(dados);
        return hex(md.digest());
    }

    private static String hex(byte[] b) {
        StringBuilder sb = new StringBuilder();
        for (byte x : b) sb.append(String.format("%02x", x & 0xff));
        return sb.toString();
    }

    private static void apagar(File f) {
        if (f == null || !f.exists()) return;
        File[] filhos = f.listFiles();
        if (filhos != null) for (File c : filhos) apagar(c);
        //noinspection ResultOfMethodCallIgnored
        f.delete();
    }
}
