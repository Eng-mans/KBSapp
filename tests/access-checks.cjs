const fs=require('fs'),ts=require('typescript'),vm=require('vm'),assert=require('node:assert/strict');
function exportsOf(path){const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports});return exports}
const {memberAccess}=exportsOf('src/access-model.ts');
const viewer={email:'view@example.com',ownerUid:'shared-owner',name:'QC',jobTitle:'Quality',role:'viewer',sections:['quality','experiments','invalid'],active:true,revision:1};
const allowed=memberAccess(viewer,true,'viewer-uid');assert.equal(allowed.owner,'shared-owner');assert.equal(allowed.admin,false);assert.deepEqual(Array.from(allowed.sections),['quality','experiments']);
assert.equal(memberAccess(null,true,'unassigned').canRead,false);assert.equal(memberAccess({...viewer,active:false},true,'viewer-uid').canRead,false);assert.equal(memberAccess(viewer,false,'viewer-uid').canRead,false);assert.equal(memberAccess({...viewer,ownerUid:''},true,'viewer-uid').canRead,false);
assert.equal(memberAccess({...viewer,userUid:'assigned-uid'},false,'assigned-uid').canRead,true);assert.equal(memberAccess({...viewer,userUid:'assigned-uid'},false,'different-uid').canRead,false);
const admin=memberAccess({...viewer,role:'admin',userUid:'admin-uid'},false,'admin-uid');assert.equal(admin.admin,true);assert.equal(admin.owner,'shared-owner');assert.equal(admin.sections.length,7);assert.equal(memberAccess({...viewer,role:'admin',active:false},true,'admin-uid').admin,false);
assert.equal(memberAccess({...viewer,sections:[]},true,'viewer-uid').canRead,false);
const rules=fs.readFileSync('firestore-standalone.rules','utf8');assert.equal(exportsOf('src/firestore-rules.ts').firestoreRules,rules);assert.match(rules,/function adminWorkspace/);assert.match(rules,/allow delete: if false/);assert.equal(memberAccess({...viewer,deleted:true},true,'viewer-uid').canRead,false);
console.log('Access tests passed: shared workspace, scoped viewer, provisioned identity, absent/inactive users, admin promotion/revocation, admin account management and revocation.');
