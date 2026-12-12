package com.kbs.industrial;

import android.content.Context;
import android.os.SystemClock;
import android.provider.Settings;
import android.security.keystore.*;
import android.util.AtomicFile;
import org.json.*;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import java.io.*;
import java.security.KeyStore;
import java.util.UUID;

/** A device-bound authorization receipt. Business records are never stored or deleted here. */
final class OfflineLease {
 private static final String ALIAS="kbs.offline.authorization.v1";
 private final Context context;private final AtomicFile file;private final String boot;
 private JSONObject grant;private long generation=0;private String boundUid="";
 OfflineLease(Context c){
  context=c;file=new AtomicFile(new File(c.getNoBackupFilesDir(),"offline-authorization-v1.bin"));
  int count=-1;try{count=Settings.Global.getInt(c.getContentResolver(),"boot_count",-1);}catch(Exception ignored){}
  // Fail closed across process restarts if this device cannot supply a reliable boot counter.
  boot=count<0?"process:"+UUID.randomUUID():"boot:"+count;
  try{grant=read();}catch(Exception ignored){grant=null;}
 }
 synchronized long generation(){return generation;}
 synchronized void bind(String uid){if(!boundUid.equals(uid)){boundUid=uid;generation++;}}
 synchronized String boundUid(){return boundUid;}
 synchronized JSONObject status(String uid)throws JSONException{
  if(grant==null)return denied("first-verification");
  if(grant.optJSONObject("member")!=null&&grant.getJSONObject("member").optString("loginMode").equals("pin")){requireRetiredSignIn(uid);return signInDenied("password-only-retired");}
  if(grant.optBoolean("signInRequired"))return signInDenied(grant.optString("signInReason","revoked"));
  String reason=OfflineLeasePolicy.rejection(uid,grant.optString("uid"),grant.optString("boot"),boot,
    grant.optLong("elapsed",-1),SystemClock.elapsedRealtime(),grant.optLong("wall",-1),System.currentTimeMillis(),grant.optBoolean("revoked"));
  if(!reason.isEmpty()){
   // A detected clock rollback is sticky; correcting the clock cannot revive the receipt.
   if(reason.equals("clock")&&!grant.optBoolean("revoked")){try{revoke(uid);}catch(Exception ignored){}}
   return denied(reason);
  }
  JSONObject out=new JSONObject(grant.toString());out.remove("boot");out.remove("elapsed");out.remove("wall");
  return out.put("allowed",true).put("remainingMs",OfflineLeasePolicy.MAX_AGE_MS-(SystemClock.elapsedRealtime()-grant.getLong("elapsed")));
 }
 static JSONObject denied(String reason)throws JSONException{return new JSONObject().put("allowed",false).put("reason",reason).put("remainingMs",0);}
 synchronized JSONObject accept(JSONObject verified,String uid,long expectedGeneration)throws Exception{
  if(expectedGeneration!=generation||!uid.equals(boundUid))return denied("account");
  if(grant!=null&&grant.optBoolean("signInRequired"))return signInDenied(grant.optString("signInReason","revoked"));
  if(grant!=null&&AuthorizationPolicy.changed(grant,verified)){requireSignIn(uid,"permissions-changed");return signInDenied("permissions-changed");}
  JSONObject next=new JSONObject(verified.toString()).put("boot",boot).put("elapsed",SystemClock.elapsedRealtime())
    .put("wall",System.currentTimeMillis()).put("revoked",false);
  // No receipt is usable until authenticated encryption and atomic storage succeed.
  write(next);grant=next;return status(uid);
 }
 synchronized void revoke(String uid)throws Exception{
  generation++;if(grant!=null&&uid.equals(grant.optString("uid"))){
   grant.put("revoked",true);
   // Retiring this receipt-only key also invalidates an older saved receipt if the next disk write fails.
   KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);ks.deleteEntry(ALIAS);write(grant);
  }
 }
 private void requireRetiredSignIn(String uid)throws JSONException{try{requireSignIn(uid,"password-only-retired");}catch(Exception e){grant.put("signInRequired",true).put("signInReason","password-only-retired");}}
 static JSONObject signInDenied(String reason)throws JSONException{return denied(reason).put("signInRequired",true);}
 synchronized void requireSignIn(String uid,String reason)throws Exception{
  if(!uid.equals(boundUid))return;
  revoke(uid);
  if(grant==null||!uid.equals(grant.optString("uid")))grant=new JSONObject().put("uid",uid).put("revoked",true);
  grant.put("signInRequired",true).put("signInReason",reason);write(grant);
 }
 // Invoked only once native encrypted Firebase Auth storage confirms sign-out has completed.
 synchronized void signedOut()throws Exception{generation++;boundUid="";grant=null;file.delete();KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);ks.deleteEntry(ALIAS);}
 private javax.crypto.SecretKey key()throws Exception{
  KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);
  if(ks.containsAlias(ALIAS))return (javax.crypto.SecretKey)ks.getKey(ALIAS,null);
  KeyGenerator g=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
  g.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
   .setKeySize(256).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());return g.generateKey();
 }
 private byte[] aad()throws Exception{return (context.getPackageName()+":offline-authorization:v1").getBytes("UTF-8");}
 private JSONObject read()throws Exception{
  try(DataInputStream in=new DataInputStream(file.openRead())){
   if(in.readInt()!=1)throw new IOException();int size=in.readInt();if(size!=12)throw new IOException();byte[] iv=new byte[size];in.readFully(iv);
   int length=in.readInt();if(length<16||length>262144)throw new IOException();byte[] sealed=new byte[length];in.readFully(sealed);if(in.read()!=-1)throw new IOException();
   Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,iv));cipher.updateAAD(aad());return new JSONObject(new String(cipher.doFinal(sealed),"UTF-8"));
  }
 }
 private void write(JSONObject value)throws Exception{
  Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.ENCRYPT_MODE,key());cipher.updateAAD(aad());byte[] sealed=cipher.doFinal(value.toString().getBytes("UTF-8"));
  FileOutputStream stream=file.startWrite();try{
   DataOutputStream out=new DataOutputStream(stream);out.writeInt(1);out.writeInt(cipher.getIV().length);out.write(cipher.getIV());out.writeInt(sealed.length);out.write(sealed);out.flush();file.finishWrite(stream);
  }catch(Exception e){file.failWrite(stream);throw e;}
 }
}
