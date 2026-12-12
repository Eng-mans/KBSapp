package com.kbs.industrial;

/** Elapsed time includes device sleep and cannot be extended by changing the wall clock. */
public final class OfflineLeasePolicy {
 public static final long MAX_AGE_MS=48L*60*60*1000;
 public static String rejection(String expectedUid,String uid,String boot,String currentBoot,
   long issuedElapsed,long elapsed,long issuedWall,long wall,boolean revoked){
  if(expectedUid==null||expectedUid.isEmpty()||!expectedUid.equals(uid))return "account";
  if(revoked)return "revoked";
  if(boot==null||!boot.equals(currentBoot)||elapsed<issuedElapsed)return "restart";
  if(issuedElapsed<0||issuedWall<=0||wall<issuedWall-120000L)return "clock";
  if(elapsed-issuedElapsed>=MAX_AGE_MS)return "expired";
  return "";
 }
 private OfflineLeasePolicy(){}
}
