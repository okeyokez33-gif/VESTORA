VESTORA KYC ADD-ON
===================

Included:
- vestora-kyc.js
- vestora-kyc.css
- index-additions.txt

IMPORTANT
---------
This is a manual KYC submission and admin-review interface for your existing Supabase schema.
It does NOT connect to Veriff or any external identity-verification provider yet.
An uploaded document is not proof of authenticity; admin approval must follow your real review
process or a properly integrated regulated verification provider.

The USA is the default country. Country-specific identity-document choices are shown.
This form deliberately does not collect SSNs or other national tax identifiers. If a provider
legitimately requires an SSN, the provider must collect it directly in its own secure flow.

INSTALL
-------
1. Upload vestora-kyc.js and vestora-kyc.css to the root of the VESTORA GitHub repository.
2. In index.html, add the CSS link shown in index-additions.txt inside <head>.
3. Add the script tag shown in index-additions.txt after app.js and before other optional add-on scripts.
4. Commit and wait for Render to deploy.
5. Test using a non-admin account and an admin account.

SECURITY CHECK BEFORE PRODUCTION
--------------------------------
- Keep the kyc-documents bucket private.
- Confirm storage SELECT policies allow only the document owner and verified admins.
- Confirm kyc_submissions UPDATE policy is admin-only, enforced by the database (not JavaScript).
- Confirm the profiles verification fields can only be changed by the database trigger/admin.
- Do not add a client-side-only withdrawal gate. Any withdrawal feature must enforce
  verification server-side / in a trusted database function or backend.
- Configure provider verification and webhook signature verification before treating a
  badge as proof of provider-verified identity.
