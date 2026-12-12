package com.kbs.industrial;
import org.json.*;
import java.util.*;
/** Only authorization fields are compared; display names and record timestamps do not log users out. */
final class AuthorizationPolicy {
 private static final String[] FIELDS={"ownerUid","userUid","email","role","active","deleted","permissionsVersion","sections","viewPermissions","editPermissions","qualityMaterialLookup","qualityFormulaView","workforceRole","workforceDepartments","loginMode"};
 static boolean changed(JSONObject before,JSONObject after)throws JSONException{
  if(before==null||!before.optString("uid").equals(after.optString("uid")))return false;
  if(before.optBoolean("isOwner")!=after.optBoolean("isOwner")||before.optBoolean("emailVerified")!=after.optBoolean("emailVerified")||!before.optString("email").equals(after.optString("email")))return true;
  JSONObject a=before.optJSONObject("member"),b=after.optJSONObject("member");if(a==null||b==null)return a!=b;
  for(String field:FIELDS)if(!canonical(a.opt(field)).equals(canonical(b.opt(field))))return true;return false;
 }
 private static String canonical(Object value)throws JSONException{
  if(value==null||value==JSONObject.NULL)return "null";
  if(value instanceof JSONArray){SortedSet<String> values=new TreeSet<>();JSONArray array=(JSONArray)value;for(int i=0;i<array.length();i++)values.add(canonical(array.get(i)));return values.toString();}
  if(value instanceof Number)return "number:"+value.toString();
  return value.getClass().getName()+":"+value.toString();
 }
}
