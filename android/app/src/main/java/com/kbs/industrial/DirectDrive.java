package com.kbs.industrial;
import java.net.*;
import java.io.*;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;
import android.util.Base64;
final class DirectDrive {
 static boolean permitted(String address){try{URL u=new URL(address);return "https".equals(u.getProtocol())&&"www.googleapis.com".equals(u.getHost())&&u.getPort()==-1&&u.getUserInfo()==null&&(u.getPath().startsWith("/drive/v3/")||u.getPath().startsWith("/upload/drive/v3/"));}catch(Exception e){return false;}}
 static JSONObject request(String token,JSONObject input)throws Exception{
  String address=input.getString("url"),method=input.optString("method","GET");
  if(!permitted(address)||!java.util.Arrays.asList("GET","POST","PUT","PATCH").contains(method))throw new IOException("forbidden-drive-destination");
  return call(token,address,method,input.optJSONObject("headers"),input.optString("body"),input.optBoolean("binary"));
 }
 static String email(String token)throws Exception{return call(token,"https://www.googleapis.com/oauth2/v3/userinfo","GET",null,"",false).getJSONObject("json").getString("email");}
 private static JSONObject call(String token,String address,String method,JSONObject headers,String body,boolean binary)throws Exception{
  if(token==null||token.length()>16000)throw new IOException();
  HttpsURLConnection c=(HttpsURLConnection)new URL(address).openConnection();c.setConnectTimeout(10000);c.setReadTimeout(30000);c.setInstanceFollowRedirects(false);c.setUseCaches(false);c.setRequestMethod(method);c.setRequestProperty("Authorization","Bearer "+token);c.setRequestProperty("Cache-Control","no-store");
  try{
   if(headers!=null){java.util.Iterator<String> keys=headers.keys();while(keys.hasNext()){String k=keys.next();if(!java.util.Arrays.asList("Range","Content-Type","Content-Range","If-Match","If-None-Match","X-Upload-Content-Type","X-Upload-Content-Length").contains(k))throw new IOException();c.setRequestProperty(k,headers.getString(k));}}
   if(!body.isEmpty()){byte[] bytes=binary?Base64.decode(body,Base64.NO_WRAP):body.getBytes("UTF-8");if(bytes.length>1048576)throw new IOException("upload-chunk-too-large");c.setDoOutput(true);try(OutputStream out=c.getOutputStream()){out.write(bytes);}}
   if(body.isEmpty()&&method.equals("PUT")){c.setDoOutput(true);c.setFixedLengthStreamingMode(0);c.getOutputStream().close();}
   int status=c.getResponseCode();String location=c.getHeaderField("Location");if(location!=null&&!permitted(location))throw new IOException("invalid-upload-session");
   InputStream stream=status<400?c.getInputStream():c.getErrorStream();ByteArrayOutputStream bytes=new ByteArrayOutputStream();if(stream!=null)try(InputStream in=stream){byte[] b=new byte[8192];int n;while((n=in.read(b))!=-1){if(bytes.size()+n>2*1024*1024)throw new IOException("use-range-download");bytes.write(b,0,n);}}
   JSONObject result=new JSONObject().put("status",status).put("location",location==null?JSONObject.NULL:location).put("etag",c.getHeaderField("ETag")).put("range",c.getHeaderField("Range")).put("contentRange",c.getHeaderField("Content-Range"));
   if(inputIsBinary(c))result.put("data",Base64.encodeToString(bytes.toByteArray(),Base64.NO_WRAP));else{String text=bytes.toString("UTF-8");result.put("text",text);try{result.put("json",new JSONObject(text));}catch(JSONException ignored){}}
   return result;
  }finally{c.disconnect();}
 }
 private static boolean inputIsBinary(HttpsURLConnection c){return c.getURL().getQuery()!=null&&c.getURL().getQuery().contains("alt=media");}
}
