package com.kbs.industrial;
import org.json.*;
public class AuthorizationPolicyTest {
 static JSONObject receipt()throws Exception{return new JSONObject("{\"uid\":\"alice\",\"email\":\"alice@test.com\",\"emailVerified\":true,\"isOwner\":false,\"member\":{\"ownerUid\":\"owner\",\"userUid\":\"alice\",\"email\":\"alice@test.com\",\"role\":\"viewer\",\"active\":true,\"permissionsVersion\":1,\"sections\":[\"quality\",\"materials\"],\"viewPermissions\":[\"quality.materials\",\"materials\"],\"editPermissions\":[],\"workforceDepartments\":[\"a\",\"b\"]}}");}
 static void changed(String field,Object value)throws Exception{JSONObject a=receipt(),b=receipt();b.getJSONObject("member").put(field,value);if(!AuthorizationPolicy.changed(a,b))throw new AssertionError(field);}
 public static void main(String[] args)throws Exception{
  JSONObject a=receipt(),b=receipt();if(AuthorizationPolicy.changed(a,b))throw new AssertionError("identical receipt");
  b.getJSONObject("member").put("name","new name").put("revision",14).put("updatedAt","now");if(AuthorizationPolicy.changed(a,b))throw new AssertionError("display-only edit");
  b=receipt();b.getJSONObject("member").put("permissionsVersion",Long.valueOf(1)).put("sections",new JSONArray("[\"materials\",\"quality\",\"materials\"]")).put("workforceDepartments",new JSONArray("[\"b\",\"a\"]"));if(AuthorizationPolicy.changed(a,b))throw new AssertionError("set ordering or numeric representation");
  changed("active",false);changed("deleted",true);changed("role","admin");changed("ownerUid","other");changed("userUid","other");changed("viewPermissions",new JSONArray("[\"materials\"]"));changed("editPermissions",new JSONArray("[\"materials\"]"));changed("sections",new JSONArray("[\"quality\"]"));changed("workforceRole","reviewer");changed("workforceDepartments",new JSONArray("[\"a\"]"));changed("qualityFormulaView",true);changed("loginMode","pin");
  b=receipt();b.put("isOwner",true);if(!AuthorizationPolicy.changed(a,b))throw new AssertionError("owner escalation");
  if(AuthorizationPolicy.changed(null,b))throw new AssertionError("fresh sign-in");b.put("uid","bob");if(AuthorizationPolicy.changed(a,b))throw new AssertionError("different user has independent baseline");
  System.out.println("PASS authorization change detection: grants/removals, admin escalation, owner/UID binding, workforce, PIN mode; same permissions in a different order and display-only edits do not force logout");
 }
}
