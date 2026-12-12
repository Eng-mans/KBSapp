package com.kbs.industrial;
import android.content.Context;
import android.security.keystore.*;
import android.util.Base64;
import org.json.*;
import javax.crypto.*;
import java.security.KeyStore;
import java.util.*;

final class SecureStore {
 private final SealedFiles files;private final Map<String,Write> writes=new HashMap<>();private final Map<String,Read> reads=new HashMap<>();
 private static class Write {String scope,key,id;long size;}
 private static class Read {String scope;SealedFiles.Record record;}
 SecureStore(SealedFiles files){this.files=files;}
 SecureStore(Context c){files=new SealedFiles(new java.io.File(c.getNoBackupFilesDir(),"work-vault-v1"),c.getPackageName(),()->{
  String alias="kbs.workdata.v1";KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);if(ks.containsAlias(alias))return (SecretKey)ks.getKey(alias,null);
  KeyGenerator g=KeyGenerator.getInstance("AES","AndroidKeyStore");g.init(new KeyGenParameterSpec.Builder(alias,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT).setKeySize(256).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());return g.generateKey();
 });}
 private Set<String> keys(String scope)throws Exception{SealedFiles.Record r=files.read(scope,"$index");Set<String> out=new HashSet<>();if(r!=null){JSONArray a=new JSONArray(new String(r.bytes,"UTF-8"));for(int i=0;i<a.length();i++)out.add(a.getString(i));}return out;}
 private void index(String scope,Set<String> keys)throws Exception{files.put(scope,"$index","{}",new JSONArray(keys).toString().getBytes("UTF-8"));}
 synchronized JSONObject handle(JSONObject m,String scope)throws Exception{
  String op=m.getString("op"),key=m.optString("key");if(key.length()>4096||key.equals("$index"))throw new Exception("invalid-key");
  if(scope.equals("auth")&&!key.startsWith("firebase:")&&!op.equals("store-read")&&!op.equals("store-close")&&!op.equals("store-chunk")&&!op.equals("store-finish")&&!op.equals("store-abort"))throw new Exception("invalid-auth-key");
  if(op.equals("store-begin")){
   if(writes.size()>3)throw new Exception("busy");Write w=new Write();w.scope=scope;w.key=key;w.id=files.begin(scope,key,m.getJSONObject("meta").toString());writes.put(w.id,w);return new JSONObject().put("handle",w.id);
  }
  if(op.equals("store-chunk")){Write w=writes.get(m.getString("handle"));if(w==null||!scope.equals(w.scope))throw new Exception("session-changed");byte[] bytes=Base64.decode(m.getString("data"),Base64.NO_WRAP);files.chunk(w.id,m.getLong("offset"),bytes);w.size+=bytes.length;return new JSONObject();}
  if(op.equals("store-finish")){Write w=writes.remove(m.getString("handle"));if(w==null||!scope.equals(w.scope))throw new Exception("session-changed");files.finish(w.id);Set<String> keys=keys(scope);keys.add(w.key);index(scope,keys);return new JSONObject().put("saved",true);}
  if(op.equals("store-abort")){Write w=writes.remove(m.getString("handle"));if(w!=null&&scope.equals(w.scope))files.abort(w.id);return new JSONObject();}
  if(op.equals("store-open")){if(reads.size()>3)throw new Exception("busy");SealedFiles.Record r=files.read(scope,key);if(r==null)return new JSONObject().put("missing",true);String id=UUID.randomUUID().toString();Read read=new Read();read.scope=scope;read.record=r;reads.put(id,read);return new JSONObject().put("handle",id).put("size",r.bytes.length).put("meta",new JSONObject(r.metadata));}
  if(op.equals("store-read")){Read r=reads.get(m.getString("handle"));if(r==null||!scope.equals(r.scope))throw new Exception("session-changed");int offset=m.getInt("offset");if(offset<0||offset>r.record.bytes.length)throw new Exception("offset");return new JSONObject().put("data",Base64.encodeToString(Arrays.copyOfRange(r.record.bytes,offset,Math.min(offset+196608,r.record.bytes.length)),Base64.NO_WRAP));}
  if(op.equals("store-close")){Read r=reads.get(m.getString("handle"));if(r!=null&&scope.equals(r.scope))reads.remove(m.getString("handle"));return new JSONObject();}
  if(op.equals("store-keys")){JSONArray result=new JSONArray();for(String k:keys(scope))if(k.startsWith(m.optString("prefix")))result.put(k);return new JSONObject().put("keys",result);}
  if(op.equals("store-remove")){Set<String> keys=keys(scope);keys.remove(key);index(scope,keys);files.remove(scope,key);return new JSONObject();}
  throw new Exception("unknown-store-operation");
 }
 synchronized boolean hasAuthSession()throws Exception{for(String key:keys("auth"))if(key.startsWith("firebase:authUser:")&&files.read("auth",key)!=null)return true;return false;}
 synchronized void close(){for(Write w:writes.values())files.abort(w.id);writes.clear();reads.clear();}
}
