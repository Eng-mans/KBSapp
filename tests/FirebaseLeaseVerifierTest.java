package com.kbs.industrial;
import org.json.*;
import java.net.*;
import java.io.*;
import javax.net.ssl.*;
import java.security.cert.Certificate;

public class FirebaseLeaseVerifierTest {
 static String identity,document;static int authStatus=200,memberStatus=200,calls=0;
 static final String TOKEN=new String(new char[100]).replace('\0','x');
 static class Connection extends HttpsURLConnection {
  Connection(URL url){super(url);}
  public void connect(){}public void disconnect(){}public boolean usingProxy(){return false;}
  public String getCipherSuite(){return "TEST";}public Certificate[] getLocalCertificates(){return null;}public Certificate[] getServerCertificates(){return null;}
  public OutputStream getOutputStream(){return new ByteArrayOutputStream();}
  public int getResponseCode(){calls++;if(getUseCaches()||getInstanceFollowRedirects())throw new AssertionError("unsafe HTTP defaults");return url.getHost().equals("identitytoolkit.googleapis.com")?authStatus:memberStatus;}
  public InputStream getInputStream(){boolean auth=url.getHost().equals("identitytoolkit.googleapis.com");
   if(!auth){if(!url.toString().contains("projects/kbs1-3e726/databases/(default)/documents/workspaceAccess/"))throw new AssertionError(url);if(!("Bearer "+TOKEN).equals(getRequestProperty("Authorization")))throw new AssertionError("must use user token");}
   return new ByteArrayInputStream((auth?identity:document).getBytes(java.nio.charset.StandardCharsets.UTF_8));
  }
 }
 interface Attempt {void run()throws Exception;}
 static void refused(Attempt attempt)throws Exception{try{attempt.run();throw new AssertionError("expected refusal");}catch(FirebaseLeaseVerifier.Refused expected){}}
 static void identity(String uid,String email,boolean verified,boolean disabled){identity=new JSONObject().put("users",new JSONArray().put(new JSONObject().put("localId",uid).put("email",email).put("emailVerified",verified).put("disabled",disabled))).toString();}
 static JSONObject member(boolean active,String bound){return new JSONObject().put("fields",new JSONObject()
  .put("active",new JSONObject().put("booleanValue",active)).put("email",new JSONObject().put("stringValue","alice@example.com"))
  .put("ownerUid",new JSONObject().put("stringValue","owner")).put("userUid",new JSONObject().put("stringValue",bound))
  .put("role",new JSONObject().put("stringValue","viewer")).put("sections",new JSONObject().put("arrayValue",new JSONObject().put("values",new JSONArray().put(new JSONObject().put("stringValue","materials"))))));}
 public static void main(String[] args)throws Exception{
  URL.setURLStreamHandlerFactory(protocol->protocol.equals("https")?new URLStreamHandler(){protected URLConnection openConnection(URL u){return new Connection(u);}}:null);
  identity("owner",FirebaseLeaseVerifier.OWNER,true,false);int before=calls;
  if(!FirebaseLeaseVerifier.verify(TOKEN,"owner").getBoolean("isOwner")||calls!=before+1)throw new AssertionError("owner validation");
  identity("owner",FirebaseLeaseVerifier.OWNER,false,false);document="{}";refused(()->FirebaseLeaseVerifier.verify(TOKEN,"owner"));
  identity("alice","alice@example.com",true,false);document=member(true,"alice").toString();
  JSONObject receipt=FirebaseLeaseVerifier.verify(TOKEN,"alice");if(receipt.getBoolean("isOwner")||!receipt.getJSONObject("member").getJSONArray("sections").getString(0).equals("materials"))throw new AssertionError();
  refused(()->FirebaseLeaseVerifier.verify(TOKEN,"bob"));
  document=member(false,"alice").toString();refused(()->FirebaseLeaseVerifier.verify(TOKEN,"alice"));
  document=member(true,"bob").toString();identity("alice","alice@example.com",false,false);refused(()->FirebaseLeaseVerifier.verify(TOKEN,"alice"));
  document=member(true,"alice").toString();FirebaseLeaseVerifier.verify(TOKEN,"alice");
  JSONObject pin=member(true,"alice");pin.getJSONObject("fields").put("loginMode",new JSONObject().put("stringValue","pin"));document=pin.toString();refused(()->FirebaseLeaseVerifier.verify(TOKEN,"alice"));document=member(true,"alice").toString();
  identity("alice","alice@example.com",true,true);refused(()->FirebaseLeaseVerifier.verify(TOKEN,"alice"));
  identity("alice","alice@example.com",true,false);memberStatus=403;refused(()->FirebaseLeaseVerifier.verify(TOKEN,"alice"));
  memberStatus=404;refused(()->FirebaseLeaseVerifier.verify(TOKEN,"alice"));memberStatus=200;
  authStatus=401;refused(()->FirebaseLeaseVerifier.verify(TOKEN,"alice"));authStatus=500;
  try{FirebaseLeaseVerifier.verify(TOKEN,"alice");throw new AssertionError();}catch(FirebaseLeaseVerifier.Refused wrong){throw new AssertionError("5xx is not revocation");}catch(IOException expected){}
  System.out.println("PASS native verifier owner/member identity, user-scoped REST, exact project, inactive/disabled/deleted/missing/unauthorized rejection, and outage handling (mock HTTPS; zero production requests)");
 }
}
