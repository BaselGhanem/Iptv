package com.baselghanem.flix;
import android.webkit.WebResourceResponse;
import android.util.Base64;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
final class Relay {
  static final String HOST="appassets.androidplatform.net";
  static WebResourceResponse err(int code) {
    return new WebResourceResponse("text/plain","UTF-8",code,"Unavailable",
      Collections.singletonMap("Cache-Control","no-store"),new ByteArrayInputStream(new byte[0]));
  }
  static boolean valid(URL u) {
    return ("http".equals(u.getProtocol())||"https".equals(u.getProtocol()))&&u.getUserInfo()==null
      &&!u.getHost().isEmpty()&&u.getRef()==null&&!HOST.equalsIgnoreCase(u.getHost());
  }
  static boolean sameOrigin(URL a,URL b){
    int ap=a.getPort()<0?a.getDefaultPort():a.getPort(), bp=b.getPort()<0?b.getDefaultPort():b.getPort();
    return a.getProtocol().equals(b.getProtocol())&&a.getHost().equalsIgnoreCase(b.getHost())&&ap==bp;
  }
  static String header(Map<String,String> m,String key){
    for(Map.Entry<String,String> e:m.entrySet())if(key.equalsIgnoreCase(e.getKey()))return e.getValue();
    return "";
  }
  static String mediaType(URL url,String t) {
    String lower=url.getPath().toLowerCase(Locale.ROOT);
    if(lower.endsWith(".m3u8")||t.contains("mpegurl"))return "application/vnd.apple.mpegurl";
    if(t.matches("(video|audio)/[a-z0-9.+_-]+"))return t;
    if(lower.endsWith(".mp4")||lower.endsWith(".m4v"))return "video/mp4";
    if(lower.endsWith(".ts"))return "video/mp2t";
    if(lower.endsWith(".webm"))return "video/webm";
    if(lower.endsWith(".mkv"))return "video/x-matroska";
    return "application/octet-stream";
  }
  static WebResourceResponse relay(String path,Map<String,String> request) {
    int split=path.indexOf('/');
    if(split<1||path.length()>18000)return err(400);
    String kind=path.substring(0,split),encoded=path.substring(split+1);
    if(!kind.matches("api|media|image")||!encoded.matches("[A-Za-z0-9_\\-]+"))return err(400);
    HttpURLConnection conn=null;
    try{
      URL url=new URL(new String(Base64.decode(encoded,Base64.URL_SAFE|Base64.NO_WRAP),StandardCharsets.UTF_8));
      if(!valid(url)||("api".equals(kind)&&!url.getPath().endsWith("/player_api.php")))return err(400);
      for(int i=0;i<6;i++){
        conn=(HttpURLConnection)url.openConnection(Proxy.NO_PROXY);
        conn.setRequestMethod("GET");conn.setInstanceFollowRedirects(false);conn.setUseCaches(false);
        conn.setConnectTimeout(9500);conn.setReadTimeout(18000);
        conn.setRequestProperty("Accept-Encoding","identity");
        conn.setRequestProperty("User-Agent","BaselFlix/1.4 Android");
        String range=header(request,"Range");
        if("media".equals(kind)&&range.matches("bytes=[0-9]*-[0-9]*"))conn.setRequestProperty("Range",range);
        int code=conn.getResponseCode();
        if(code==301||code==302||code==303||code==307||code==308){
          String location=conn.getHeaderField("Location");
          if(location==null)return err(502);
          URL next=new URL(url,location);
          conn.disconnect();conn=null;
          if(!valid(next)||("https".equals(url.getProtocol())&&!"https".equals(next.getProtocol()))
                ||("api".equals(kind)&&!sameOrigin(url,next)))return err(403);
          url=next;continue;
        }
        if(code!=200&&code!=206)return err(code>=400&&code<=599?code:502);
        String content=Optional.ofNullable(conn.getContentType()).orElse("").split(";")[0].trim().toLowerCase(Locale.ROOT);
        String mime="api".equals(kind)?"application/json":("image".equals(kind)?content:mediaType(url,content));
        if("image".equals(kind)&&!mime.matches("image/(jpeg|jpg|png|x-png|webp|gif|avif)|application/octet-stream"))return err(415);
        Map<String,String> headers=new HashMap<>();
        headers.put("Cache-Control","no-store");headers.put("X-Content-Type-Options","nosniff");
        headers.put("Content-Security-Policy","default-src 'none'; sandbox");
        for(String h:new String[]{"Content-Length","Content-Range","Accept-Ranges"}){
          String v=conn.getHeaderField(h);if(v!=null)headers.put(h,v);
        }
        if("media".equals(kind)&&mime.contains("mpegurl"))headers.put("X-Basel-Source",url.toExternalForm());
        final HttpURLConnection active=conn;
        InputStream input=conn.getInputStream();
        final long cap="image".equals(kind)?2500000L:"api".equals(kind)?64L*1024*1024:Long.MAX_VALUE;
        if(conn.getContentLengthLong()>cap){input.close();return err(413);}
        InputStream safe=new FilterInputStream(input){
          long count=0;
          void limit(int n)throws IOException{if(n>0&&(count+=n)>cap){close();throw new IOException("Size limit");}}
          @Override public int read()throws IOException{int x=in.read();if(x>=0)limit(1);return x;}
          @Override public int read(byte[] b,int o,int l)throws IOException{int n=in.read(b,o,l);limit(n);return n;}
          @Override public void close()throws IOException{try{super.close();}finally{active.disconnect();}}
        };
        conn=null;
        return new WebResourceResponse(mime,"api".equals(kind)?"UTF-8":null,code,code==206?"Partial Content":"OK",headers,safe);
      }
      return err(502);
    }catch(IOException|RuntimeException e){return err(502);}
    finally{if(conn!=null)conn.disconnect();}
  }
}
