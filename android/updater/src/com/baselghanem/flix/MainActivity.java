package com.baselghanem.flix;

import android.app.Activity;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.view.*;
import android.webkit.*;
import android.widget.FrameLayout;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

public final class MainActivity extends Activity {
  static final String HOST=Relay.HOST, HOME="https://"+HOST+"/index.html";
  static final String PREFIX="/__basel/";
  WebView web;
  UpdateInstaller updater;
  FrameLayout root;
  View full;
  WebChromeClient.CustomViewCallback fullCallback;

  @Override public void onCreate(Bundle state) {
    super.onCreate(state);
    getWindow().setStatusBarColor(0xff15131e);
    getWindow().setNavigationBarColor(0xff15131e);
    root=new FrameLayout(this);
    root.setBackgroundColor(0xff15131e);
    root.setOnApplyWindowInsetsListener((v,i)->{
      if (full==null) root.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),
                                       i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());
      else root.setPadding(0,0,0,0);
      return i;
    });
    web=new WebView(this);
    updater=new UpdateInstaller(this);
    web.setBackgroundColor(0xff15131e);
    root.addView(web,new FrameLayout.LayoutParams(-1,-1));
    setContentView(root);
    root.requestApplyInsets();
    WebSettings s=web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(false);
    s.setAllowFileAccessFromFileURLs(false);
    s.setAllowUniversalAccessFromFileURLs(false);
    s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    android.webkit.CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
    web.setWebViewClient(new WebViewClient(){
      @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){
        Uri u=req.getUrl();
        if(req.isForMainFrame()&&req.hasGesture()&&"https".equals(u.getScheme())&&HOST.equals(u.getHost())&&u.getPort()==-1&&"/__flix_update/install".equals(u.getEncodedPath())&&u.getEncodedQuery()==null&&u.getFragment()==null)updater.begin();
        return true;
      }
      @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest req) {
        Uri uri=req.getUrl();
        if(!"https".equals(uri.getScheme())||!HOST.equals(uri.getHost())||uri.getPort()!=-1) return null;
        String path=uri.getEncodedPath();
        if(path==null||!"GET".equals(req.getMethod()))return Relay.err(403);
        if("/__flix_update/manifest.json".equals(path)&&!req.isForMainFrame())return updater.manifestResponse();
        if(path.startsWith(PREFIX)) {
          if(req.isForMainFrame()) return Relay.err(403);
          return Relay.relay(path.substring(PREFIX.length()),req.getRequestHeaders());
        }
        if(!path.matches("/(?:index\\.html|(?:android|provider|app|hls|mpegts|updater|tablet-keyboard)\\.js|style\\.css|icon\\.png|intro-sound\\.wav|fonts/[a-zA-Z0-9-]+\\.woff2)")) return Relay.err(404);
        try {
          String mime=path.endsWith(".html")?"text/html":path.endsWith(".js")?"application/javascript":
            path.endsWith(".css")?"text/css":path.endsWith(".png")?"image/png":path.endsWith(".wav")?"audio/wav":"font/woff2";
          return new WebResourceResponse(mime,mime.startsWith("text/")||mime.endsWith("javascript")?"UTF-8":null,
            200,"OK",Collections.singletonMap("X-Content-Type-Options","nosniff"),getAssets().open(path.substring(1)));
        }catch(IOException e){return Relay.err(404);}
      }
    });
    web.setWebChromeClient(new WebChromeClient(){
      @Override public void onShowCustomView(View view,CustomViewCallback cb){
        if(full!=null){cb.onCustomViewHidden();return;}
        full=view;fullCallback=cb;
        view.setBackgroundColor(Color.BLACK);root.addView(view,new FrameLayout.LayoutParams(-1,-1));
        web.setVisibility(View.INVISIBLE);root.setPadding(0,0,0,0);
        root.setSystemUiVisibility(5894);root.requestApplyInsets();
      }
      @Override public void onHideCustomView(){hideFull();}
    });
    web.loadUrl(HOME);
  }
  void hideFull() {
    if(full==null)return;
    root.removeView(full);full=null;web.setVisibility(View.VISIBLE);
    root.setSystemUiVisibility(0);root.requestApplyInsets();
    WebChromeClient.CustomViewCallback cb=fullCallback;fullCallback=null;
    if(cb!=null)cb.onCustomViewHidden();
  }
  void pausePlayer(){if(web!=null)web.evaluateJavascript("if(window.BaselAndroidPause)window.BaselAndroidPause()",null);}
  @Override public void onWindowFocusChanged(boolean active){super.onWindowFocusChanged(active);if(!active&&web!=null)web.postDelayed(()->{if(!hasWindowFocus())pausePlayer();},400);}
  @Override protected void onPause(){if(updater!=null)updater.onPause();pausePlayer();if(web!=null)web.onPause();super.onPause();}
  @Override protected void onResume(){super.onResume();if(web!=null)web.onResume();if(updater!=null)updater.onResume();}
  @Override public void onBackPressed(){
    if(full!=null){hideFull();return;}
    if(web==null){super.onBackPressed();return;}
    web.evaluateJavascript("!!(window.BaselAndroidBack&&window.BaselAndroidBack())",r->{if(!"true".equals(r))moveTaskToBack(true);});
  }
}
