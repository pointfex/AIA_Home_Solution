# Version 2.0 product specification

## Storefront

- The storefront is English-only, with light and dark themes. It has no language switcher.
- Products are organized into two category layers, parent and subcategory.
- Prices are hidden by default. An administrator controls public visibility with **View Price**.
- Public availability is shown as **In Stock** or **Pre Order**. Unavailable products stay in the workspace until they can be offered again. Exact stock counts stay private.
- Visitors can submit quotation requests from the cart and use the site's contact and careers flows.

## Accounts and workspace

Phone number is the primary account identifier. Google OAuth is supported. Customer sign-in and registration use no phone or email OTP. Super Admin sessions require authenticator MFA.

| Role | Access |
| --- | --- |
| Super Admin | Root administration and full business access. This role cannot be removed or demoted. |
| Admin | Permission-scoped business administration. Admins cannot remove another Admin or the Super Admin. |
| Staff | Orders, Requests, and Messages. |
| Customer | Personal account and access to issued quotation versions shared through the verified-email grant workflow. |

Customer orders and phone-linked request history still need backend support.

## Commercial documents

- Quotations show Grand Total as the single summary total. Sales memos also show Paid Amount and Balance Due.
- Empty Terms, Payment Terms, and Prepared By fields omit their headings and contents.
- Each printed page carries a page number, logo watermark, and `AI-generated document · Generated {date}, {time} (Asia/Dhaka)` stamp. The server supplies the time used by commercial previews and archive renders.
- The current Quotation and Sales Memo templates are the layout baseline. No external PDF reference was supplied.
