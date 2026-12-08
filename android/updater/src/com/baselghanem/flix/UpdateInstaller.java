package com.baselghanem.flix;

import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.webkit.WebResourceResponse;
import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.Collections;
import java.util.concurrent.atomic.AtomicBoolean;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

final class UpdateInstaller {
  private static final String PAGE="https://baselghanem.github.io/Iptv/a/";
  private static final int LIMIT=25*1024*1024;
  private final MainActivity a;
  private final AtomicBoolean running=new AtomicBoolean();
  private boolean awaitingPermission, pausedForPermission;

  UpdateInstaller(MainActivity activity){a=activity;}
  private static HttpsURLConnection connection(String path,int timeout)throws Exception{
    HttpsURLConnection c=(HttpsURLConnection)new URL(PAGE+path).openConnection();
    c.setConnectTimeout(6000);c.setReadTimeout(timeout);c.setInstanceFollowRedirects(false);
    c.setUseCaches(false);c.setRequestProperty("Cache-Control","no-cache");
    c.setRequestProperty("Accept-Encoding","identity");return c;
  }
  private static byte[] readManifest()throws Exception{
    HttpsURLConnection c=connection("update.json?ts="+System.currentTimeMillis(),6000);
    try{
      if(c.getResponseCode()!=200)throw new IOException("Manifest unavailable");
      try(InputStream in=c.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
        byte[] b=new byte[1024];int n;
        while((n=in.read(b))!=-1){if(out.size()+n>4096)throw new IOException("Invalid manifest");out.write(b,0,n);}
        return out.toByteArray();
      }
    }finally{c.disconnect();}
  }
  private static JSONObject manifest()throws Exception{
    JSONObject m=new JSONObject(new String(readManifest(),StandardCharsets.UTF_8));
    String v=m.getString("version"),sha=m.getString("sha256");
    int size=m.getInt("size"),code=m.getInt("versionCode");
    if(m.getInt("schema")!=1||!v.matches("[0-9]{1,3}(\\.[0-9]{1,3}){2}")||!sha.matches("[a-f0-9]{64}")||size<1||size>LIMIT||code<1)
      throw new IOException("Invalid manifest");
    return m;
  }
  WebResourceResponse manifestResponse(){
    try{
      JSONObject m=manifest();
      PackageInfo current=a.getPackageManager().getPackageInfo(a.getPackageName(),0);
      m.put("installedCode",current.versionCode);
      byte[] b=m.toString().getBytes(StandardCharsets.UTF_8);
      return new WebResourceResponse("application/json","UTF-8",200,"OK",
        Collections.singletonMap("Cache-Control","no-store"),new ByteArrayInputStream(b));
    }catch(Exception e){return Relay.err(503);}
  }
  private void tell(String message){
    a.runOnUiThread(()->{if(!a.isDestroyed()&&a.web!=null)a.web.evaluateJavascript(
      "if(window.BaselUpdaterNative)window.BaselUpdaterNative("+JSONObject.quote(message)+")",null);});
  }
  void onPause(){if(awaitingPermission)pausedForPermission=true;}
  void onResume(){
    if(!awaitingPermission||!pausedForPermission)return;
    awaitingPermission=false;pausedForPermission=false;
    if(canInstall())begin();else tell("permission");
  }
  private boolean canInstall(){
    return Build.VERSION.SDK_INT<26||a.getPackageManager().canRequestPackageInstalls();
  }
  void begin(){
    if(running.get()||awaitingPermission)return;
    if(!canInstall()){
      try{
        awaitingPermission=true;pausedForPermission=false; tell("permission");
        a.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+a.getPackageName())));
      }catch(Exception e){awaitingPermission=false;tell("error");}
      return;
    }
    if(!running.compareAndSet(false,true))return;
    tell("downloading");
    new Thread(()->{
      try{download();a.runOnUiThread(this::showInstaller);}
      catch(Exception e){running.set(false);tell("error");}
    },"Basel-Flix-Update").start();
  }
  private void download()throws Exception{
    JSONObject m=manifest();
    int version=m.getInt("versionCode"), size=m.getInt("size");
    PackageManager pm=a.getPackageManager();
    PackageInfo current=pm.getPackageInfo(a.getPackageName(),PackageManager.GET_SIGNATURES);
    if(version<=current.versionCode)throw new IOException("No newer version");
    File result=UpdateProvider.apk(a); File temp=File.createTempFile("flix-",".apk",a.getCacheDir());
    HttpsURLConnection c=connection("flix.apk?version="+version,15000);
    try{
      if(c.getResponseCode()!=200)throw new IOException("Download unavailable");
      MessageDigest hash=MessageDigest.getInstance("SHA-256"); int bytes=0,n;byte[] b=new byte[16384];
      try(InputStream input=c.getInputStream();FileOutputStream output=new FileOutputStream(temp)){
        while((n=input.read(b))!=-1){
          bytes+=n;if(bytes>size||bytes>LIMIT)throw new IOException("APK size mismatch");
          output.write(b,0,n);hash.update(b,0,n);
        }
      }
      StringBuilder hex=new StringBuilder(64);
      for(byte x:hash.digest())hex.append(Character.forDigit((x>>4)&15,16)).append(Character.forDigit(x&15,16));
      if(bytes!=size||!hex.toString().equals(m.getString("sha256")))throw new IOException("APK hash mismatch");
      PackageInfo next=pm.getPackageArchiveInfo(temp.getPath(),PackageManager.GET_SIGNATURES);
      if(next==null||!a.getPackageName().equals(next.packageName)||next.versionCode!=version||
         current.signatures==null||next.signatures==null||!Arrays.equals(current.signatures,next.signatures))
        throw new IOException("APK identity mismatch");
      if(!temp.renameTo(result))throw new IOException("Cannot save update");
    }finally{c.disconnect();temp.delete();}
  }
  private void showInstaller(){
    running.set(false);
    try{
      if(a.isFinishing()||a.isDestroyed())return;
      Intent i=new Intent(Intent.ACTION_VIEW).setDataAndType(UpdateProvider.URI,UpdateProvider.MIME);
      i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
      i.setClipData(ClipData.newRawUri("Basel Flix",UpdateProvider.URI));
      a.startActivity(i);tell("installer");
    }catch(Exception e){tell("error");}
  }
}
