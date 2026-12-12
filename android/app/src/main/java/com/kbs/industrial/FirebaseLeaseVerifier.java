package com.kbs.industrial;

import org.json.*;
import java.io.*;
import java.net.*;
import javax.net.ssl.HttpsURLConnection;
import java.util.Locale;

/** User-token requests only: no Admin SDK, service credentials, hosting or production writes. */
final class FirebaseLeaseVerifier {
 static final String PROJECT="kbs1-3e726";
 static final String OWNER="ji4mans13@gmail.com";
 // Public Firebase project identifier, not a service-account secret.
 static final String API_KEY="AIzaSyDIPQQh_C5gE55kwy8Hono04WaEb6WlXZw";
 static final class Refused extends IOException { Refused(){super("authorization-refused");} }
 static JSONObject verify(String token,String uid)throws Exception{
  if(token==null||token.length()<50||token.length()>16000||uid==null||uid.isEmpty())throw new Refused();
  JSONObject identity=request("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key="+API_KEY,
    new JSONObject().put("idToken",token).toString(),null);
  JSONArray users=identity.optJSONArray("users");
  if(users==null||users.length()!=1)throw new Refused();
  JSONObject user=users.getJSONObject(0);
  if(!uid.equals(user.optString("localId"))||user.optBoolean("disabled"))throw new Refused();
  String email=user.optString("email").toLowerCase(Locale.ROOT);
  boolean verified=user.optBoolean("emailVerified");
  if(email.isEmpty())throw new Refused();
  boolean owner=OWNER.equals(email)&&verified;
  JSONObject member=null;
  if(!owner){
   JSONObject document=request("https://firestore.googleapis.com/v1/projects/"+PROJECT+
     "/databases/(default)/documents/workspaceAccess/"+URLEncoder.encode(email,"UTF-8").replace("+","%20"),null,token);
   member=decodeMap(document.optJSONObject("fields"));
   if(member.optString("loginMode").equals("pin")||!member.optBoolean("active")||member.optBoolean("deleted")||member.optString("ownerUid").isEmpty()
     ||!email.equals(member.optString("email").toLowerCase(Locale.ROOT))
     ||(!verified&&!uid.equals(member.optString("userUid"))))throw new Refused();
   // Explicit member records only; legacy client/custom-claim fallback never mints an offline lease.
   boolean any=member.optString("role").equals("admin");
   for(String field:new String[]{"sections","viewPermissions","editPermissions"}){
    JSONArray values=member.optJSONArray(field);any|=values!=null&&values.length()>0;
   }
   if(!any)throw new Refused();
  }
  return new JSONObject().put("uid",uid).put("email",email).put("emailVerified",verified).put("isOwner",owner)
    .put("member",member==null?JSONObject.NULL:member);
 }
 static JSONObject decodeMap(JSONObject fields)throws JSONException{
  JSONObject out=new JSONObject();if(fields==null)return out;
  java.util.Iterator<String> keys=fields.keys();while(keys.hasNext()){String k=keys.next();out.put(k,decode(fields.getJSONObject(k)));}return out;
 }
 static Object decode(JSONObject v)throws JSONException{
  if(v.has("stringValue"))return v.getString("stringValue");
  if(v.has("booleanValue"))return v.getBoolean("booleanValue");
  if(v.has("integerValue"))return v.getLong("integerValue");
  if(v.has("arrayValue")){JSONArray a=v.getJSONObject("arrayValue").optJSONArray("values"),out=new JSONArray();if(a!=null)for(int i=0;i<a.length();i++)out.put(decode(a.getJSONObject(i)));return out;}
  if(v.has("mapValue"))return decodeMap(v.getJSONObject("mapValue").optJSONObject("fields"));
  return JSONObject.NULL;
 }
 private static JSONObject request(String url,String body,String token)throws Exception{
  HttpsURLConnection c=(HttpsURLConnection)new URL(url).openConnection();
  c.setConnectTimeout(10000);c.setReadTimeout(10000);c.setUseCaches(false);c.setInstanceFollowRedirects(false);
  c.setRequestProperty("Cache-Control","no-cache, no-store");
  if(token!=null)c.setRequestProperty("Authorization","Bearer "+token);
  try{
   if(body!=null){c.setRequestMethod("POST");c.setDoOutput(true);c.setRequestProperty("Content-Type","application/json");try(OutputStream out=c.getOutputStream()){out.write(body.getBytes("UTF-8"));}}
   int status=c.getResponseCode();
   if(status==400||status==401||status==403||status==404)throw new Refused();
   if(status!=200)throw new IOException("verification-unavailable");
   ByteArrayOutputStream bytes=new ByteArrayOutputStream();try(InputStream in=c.getInputStream()){
    byte[] buffer=new byte[8192];int n;while((n=in.read(buffer))!=-1){if(bytes.size()+n>262144)throw new IOException("response-too-large");bytes.write(buffer,0,n);}
   }return new JSONObject(bytes.toString("UTF-8"));
  }finally{c.disconnect();}
 }
}
