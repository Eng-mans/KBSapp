# KBS Firebase setup

Project: kbs1-3e726. The public web config is in src/firebase.ts. No admin credential is needed by the browser.

1. Firebase Authentication: enable Email/Password and manually add the owner's user. No registration UI is provided.
2. Create the default Cloud Firestore database in production mode.
3. In Firestore Rules, publish the exact firestore.rules in this checkout. Data is isolated under users/{authenticated UID}/materials. Unauthenticated access, cross-user access and deletion are denied.
4. If Authentication asks for a domain, add kbs-industrial-workspace.glossyduck1.chatgpt.site to Authorized domains.
5. Open the Materials section, sign in with the account created in step 1, and click the one-time transfer button from the browser holding the latest local data.
6. Verify a material exists in Firestore, then sign in from another browser with the same account. Check an edit appears in both. Only then treat live synchronization as verified.

Records remain in local storage until transfer. The one-time transfer is atomic and cannot replace an already initialized cloud dataset. Edits and imports use a revision transaction to reject concurrent stale writes. Transfers/imports with more than 450 changed records are stopped; divide larger uploads. No record deletion is implemented. On logout, local data is shown again and is labeled as local.

This phase connects Materials only. Other sections remain prototypes. TDS/SDS URLs still point to SharePoint; their documents are not uploaded to Firebase.
