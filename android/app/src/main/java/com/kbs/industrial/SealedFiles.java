package com.kbs.industrial;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import java.io.*;
import java.security.SecureRandom;
import java.util.*;

/** Streaming authenticated storage. No plaintext temporary files. Injectable key for JVM tests. */
final class SealedFiles {
 interface Key {javax.crypto.SecretKey get()throws Exception;}
 static final long LIMIT=110L*1024*1024;
 private final File root;private final Key key;private final String application;
 private final Map<String,Writer> pending=new HashMap<>();
 static final class Record {final String metadata;final byte[] bytes;Record(String m,byte[] b){metadata=m;bytes=b;}}
 private static final class Writer {String scope,name;File temp,target;FileOutputStream out;Cipher cipher;long size;}
 SealedFiles(File root,String app,Key k){this.root=root;application=app;key=k;root.mkdirs();}
 static String digest(String value)throws Exception{byte[] hash=java.security.MessageDigest.getInstance("SHA-256").digest(value.getBytes("UTF-8"));StringBuilder s=new StringBuilder();for(byte b:hash)s.append(String.format(java.util.Locale.ROOT,"%02x",b&255));return s.toString();}
 private File target(String scope,String name)throws Exception{File dir=new File(root,digest(scope));if(!dir.exists()&&!dir.mkdirs())throw new IOException("storage-unavailable");return new File(dir,digest(name)+".bin");}
 private byte[] aad(String scope,String name)throws Exception{return (application+"|work-v1|"+scope+"|"+name).getBytes("UTF-8");}
 synchronized String begin(String scope,String name,String metadata)throws Exception{
  byte[] meta=metadata.getBytes("UTF-8");if(meta.length>16384)throw new IOException("metadata-too-large");
  for(Writer w:pending.values())if(w.scope.equals(scope)&&w.name.equals(name))throw new IOException("entry-busy");
  Writer w=new Writer();w.scope=scope;w.name=name;w.target=target(scope,name);w.temp=File.createTempFile("pending-",".sealed",w.target.getParentFile());
  try{w.out=new FileOutputStream(w.temp);w.cipher=Cipher.getInstance("AES/GCM/NoPadding");w.cipher.init(Cipher.ENCRYPT_MODE,key.get());w.cipher.updateAAD(aad(scope,name));
   DataOutputStream header=new DataOutputStream(w.out);header.writeInt(1);header.write(w.cipher.getIV());
   ByteArrayOutputStream m=new ByteArrayOutputStream();DataOutputStream d=new DataOutputStream(m);d.writeInt(meta.length);d.write(meta);writeCipher(w,m.toByteArray());
   String id=UUID.randomUUID().toString();pending.put(id,w);return id;
  }catch(Exception e){if(w.out!=null)w.out.close();w.temp.delete();throw e;}
 }
 private void writeCipher(Writer w,byte[] b)throws Exception{byte[] sealed=w.cipher.update(b);if(sealed!=null)w.out.write(sealed);}
 synchronized void chunk(String id,long offset,byte[] b)throws Exception{Writer w=pending.get(id);if(w==null||offset!=w.size||b.length>196608||w.size+b.length>LIMIT)throw new IOException("invalid-chunk");writeCipher(w,b);w.size+=b.length;}
 synchronized long finish(String id)throws Exception{Writer w=pending.remove(id);if(w==null)throw new IOException("missing-write");try{w.out.write(w.cipher.doFinal());w.out.flush();w.out.getFD().sync();w.out.close();if(!w.temp.renameTo(w.target))throw new IOException("commit-failed");return w.size;}catch(Exception e){try{w.out.close();}catch(Exception ignored){}w.temp.delete();throw e;}}
 synchronized void abort(String id){Writer w=pending.remove(id);if(w!=null){try{w.out.close();}catch(Exception ignored){}w.temp.delete();}}
 synchronized Record read(String scope,String name)throws Exception{
  File file=target(scope,name);if(!file.exists())return null;if(file.length()>LIMIT+16432)throw new IOException("entry-too-large");
  try(DataInputStream in=new DataInputStream(new FileInputStream(file))){if(in.readInt()!=1)throw new IOException("invalid-version");byte[] iv=new byte[12];in.readFully(iv);
   Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.DECRYPT_MODE,key.get(),new GCMParameterSpec(128,iv));c.updateAAD(aad(scope,name));
   ByteArrayOutputStream encrypted=new ByteArrayOutputStream();byte[] b=new byte[65536];int n;while((n=in.read(b))!=-1)encrypted.write(b,0,n);
   byte[] verified=c.doFinal(encrypted.toByteArray()); // Authenticate the entire entry before releasing any plaintext.
   DataInputStream plain=new DataInputStream(new ByteArrayInputStream(verified));int len=plain.readInt();if(len<0||len>16384||len>verified.length-4)throw new IOException("invalid-metadata");byte[] meta=new byte[len];plain.readFully(meta);
   return new Record(new String(meta,"UTF-8"),Arrays.copyOfRange(verified,4+len,verified.length));
  }
 }
 synchronized void put(String scope,String name,String metadata,byte[] bytes)throws Exception{String id=begin(scope,name,metadata);try{for(int offset=0;offset<bytes.length;offset+=196608)chunk(id,offset,Arrays.copyOfRange(bytes,offset,Math.min(bytes.length,offset+196608)));finish(id);}catch(Exception e){abort(id);throw e;}}
 synchronized void remove(String scope,String name)throws Exception{File f=target(scope,name);if(f.exists()&&!f.delete())throw new IOException("remove-failed");}
}
