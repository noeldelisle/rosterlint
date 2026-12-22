<!-- Example data for rosterlint. Not instructions for this repository. -->

# Acme API

The public REST API. Handlers live in `src/routes`, one file per resource.

- Validate every request body with the schema next to its handler.
- Return errors through `problem()`, so that clients always get the same shape.

## Route reference

Pasted from the generated docs so that agents can find a route without searching.

| Method | Path | What it does | Team |
| --- | --- | --- | --- |
| GET | `/v1/invoices` | List invoices, newest first, 50 per page | billing |
| POST | `/v1/invoices` | Create an invoice | billing |
| GET | `/v1/invoices/{id}` | Fetch one invoice with its related records | billing |
| PATCH | `/v1/invoices/{id}` | Change some fields of an invoice | billing |
| DELETE | `/v1/invoices/{id}` | Archive an invoice, reversible for 30 days | billing |
| GET | `/v1/invoices/{id}/history` | List every change to an invoice | billing |
| POST | `/v1/invoices/search` | Search invoices by field, date and tag | billing |
| POST | `/v1/invoices/bulk` | Create or change up to 500 invoices | billing |
| GET | `/v1/invoices/export` | Download invoices as CSV, up to 10,000 rows | billing |
| GET | `/v1/invoices/stats` | Count invoices by status and by month | billing |
| POST | `/v1/invoices/{id}/restore` | Bring back one of the archived invoices | billing |
| GET | `/v1/customers` | List customers, newest first, 50 per page | accounts |
| POST | `/v1/customers` | Create a customer | accounts |
| GET | `/v1/customers/{id}` | Fetch one customer with its related records | accounts |
| PATCH | `/v1/customers/{id}` | Change some fields of a customer | accounts |
| DELETE | `/v1/customers/{id}` | Archive a customer, reversible for 30 days | accounts |
| GET | `/v1/customers/{id}/history` | List every change to a customer | accounts |
| POST | `/v1/customers/search` | Search customers by field, date and tag | accounts |
| POST | `/v1/customers/bulk` | Create or change up to 500 customers | accounts |
| GET | `/v1/customers/export` | Download customers as CSV, up to 10,000 rows | accounts |
| GET | `/v1/customers/stats` | Count customers by status and by month | accounts |
| POST | `/v1/customers/{id}/restore` | Bring back one of the archived customers | accounts |
| GET | `/v1/subscriptions` | List subscriptions, newest first, 50 per page | billing |
| POST | `/v1/subscriptions` | Create a subscription | billing |
| GET | `/v1/subscriptions/{id}` | Fetch one subscription with its related records | billing |
| PATCH | `/v1/subscriptions/{id}` | Change some fields of a subscription | billing |
| DELETE | `/v1/subscriptions/{id}` | Archive a subscription, reversible for 30 days | billing |
| GET | `/v1/subscriptions/{id}/history` | List every change to a subscription | billing |
| POST | `/v1/subscriptions/search` | Search subscriptions by field, date and tag | billing |
| POST | `/v1/subscriptions/bulk` | Create or change up to 500 subscriptions | billing |
| GET | `/v1/subscriptions/export` | Download subscriptions as CSV, up to 10,000 rows | billing |
| GET | `/v1/subscriptions/stats` | Count subscriptions by status and by month | billing |
| POST | `/v1/subscriptions/{id}/restore` | Bring back one of the archived subscriptions | billing |
| GET | `/v1/payments` | List payments, newest first, 50 per page | billing |
| POST | `/v1/payments` | Create a payment | billing |
| GET | `/v1/payments/{id}` | Fetch one payment with its related records | billing |
| PATCH | `/v1/payments/{id}` | Change some fields of a payment | billing |
| DELETE | `/v1/payments/{id}` | Archive a payment, reversible for 30 days | billing |
| GET | `/v1/payments/{id}/history` | List every change to a payment | billing |
| POST | `/v1/payments/search` | Search payments by field, date and tag | billing |
| POST | `/v1/payments/bulk` | Create or change up to 500 payments | billing |
| GET | `/v1/payments/export` | Download payments as CSV, up to 10,000 rows | billing |
| GET | `/v1/payments/stats` | Count payments by status and by month | billing |
| POST | `/v1/payments/{id}/restore` | Bring back one of the archived payments | billing |
| GET | `/v1/refunds` | List refunds, newest first, 50 per page | billing |
| POST | `/v1/refunds` | Create a refund | billing |
| GET | `/v1/refunds/{id}` | Fetch one refund with its related records | billing |
| PATCH | `/v1/refunds/{id}` | Change some fields of a refund | billing |
| DELETE | `/v1/refunds/{id}` | Archive a refund, reversible for 30 days | billing |
| GET | `/v1/refunds/{id}/history` | List every change to a refund | billing |
| POST | `/v1/refunds/search` | Search refunds by field, date and tag | billing |
| POST | `/v1/refunds/bulk` | Create or change up to 500 refunds | billing |
| GET | `/v1/refunds/export` | Download refunds as CSV, up to 10,000 rows | billing |
| GET | `/v1/refunds/stats` | Count refunds by status and by month | billing |
| POST | `/v1/refunds/{id}/restore` | Bring back one of the archived refunds | billing |
| GET | `/v1/credit-notes` | List credit notes, newest first, 50 per page | billing |
| POST | `/v1/credit-notes` | Create a credit note | billing |
| GET | `/v1/credit-notes/{id}` | Fetch one credit note with its related records | billing |
| PATCH | `/v1/credit-notes/{id}` | Change some fields of a credit note | billing |
| DELETE | `/v1/credit-notes/{id}` | Archive a credit note, reversible for 30 days | billing |
| GET | `/v1/credit-notes/{id}/history` | List every change to a credit note | billing |
| POST | `/v1/credit-notes/search` | Search credit notes by field, date and tag | billing |
| POST | `/v1/credit-notes/bulk` | Create or change up to 500 credit notes | billing |
| GET | `/v1/credit-notes/export` | Download credit notes as CSV, up to 10,000 rows | billing |
| GET | `/v1/credit-notes/stats` | Count credit notes by status and by month | billing |
| POST | `/v1/credit-notes/{id}/restore` | Bring back one of the archived credit notes | billing |
| GET | `/v1/products` | List products, newest first, 50 per page | catalog |
| POST | `/v1/products` | Create a product | catalog |
| GET | `/v1/products/{id}` | Fetch one product with its related records | catalog |
| PATCH | `/v1/products/{id}` | Change some fields of a product | catalog |
| DELETE | `/v1/products/{id}` | Archive a product, reversible for 30 days | catalog |
| GET | `/v1/products/{id}/history` | List every change to a product | catalog |
| POST | `/v1/products/search` | Search products by field, date and tag | catalog |
| POST | `/v1/products/bulk` | Create or change up to 500 products | catalog |
| GET | `/v1/products/export` | Download products as CSV, up to 10,000 rows | catalog |
| GET | `/v1/products/stats` | Count products by status and by month | catalog |
| POST | `/v1/products/{id}/restore` | Bring back one of the archived products | catalog |
| GET | `/v1/prices` | List prices, newest first, 50 per page | catalog |
| POST | `/v1/prices` | Create a price | catalog |
| GET | `/v1/prices/{id}` | Fetch one price with its related records | catalog |
| PATCH | `/v1/prices/{id}` | Change some fields of a price | catalog |
| DELETE | `/v1/prices/{id}` | Archive a price, reversible for 30 days | catalog |
| GET | `/v1/prices/{id}/history` | List every change to a price | catalog |
| POST | `/v1/prices/search` | Search prices by field, date and tag | catalog |
| POST | `/v1/prices/bulk` | Create or change up to 500 prices | catalog |
| GET | `/v1/prices/export` | Download prices as CSV, up to 10,000 rows | catalog |
| GET | `/v1/prices/stats` | Count prices by status and by month | catalog |
| POST | `/v1/prices/{id}/restore` | Bring back one of the archived prices | catalog |
| GET | `/v1/coupons` | List coupons, newest first, 50 per page | catalog |
| POST | `/v1/coupons` | Create a coupon | catalog |
| GET | `/v1/coupons/{id}` | Fetch one coupon with its related records | catalog |
| PATCH | `/v1/coupons/{id}` | Change some fields of a coupon | catalog |
| DELETE | `/v1/coupons/{id}` | Archive a coupon, reversible for 30 days | catalog |
| GET | `/v1/coupons/{id}/history` | List every change to a coupon | catalog |
| POST | `/v1/coupons/search` | Search coupons by field, date and tag | catalog |
| POST | `/v1/coupons/bulk` | Create or change up to 500 coupons | catalog |
| GET | `/v1/coupons/export` | Download coupons as CSV, up to 10,000 rows | catalog |
| GET | `/v1/coupons/stats` | Count coupons by status and by month | catalog |
| POST | `/v1/coupons/{id}/restore` | Bring back one of the archived coupons | catalog |
| GET | `/v1/projects` | List projects, newest first, 50 per page | workspace |
| POST | `/v1/projects` | Create a project | workspace |
| GET | `/v1/projects/{id}` | Fetch one project with its related records | workspace |
| PATCH | `/v1/projects/{id}` | Change some fields of a project | workspace |
| DELETE | `/v1/projects/{id}` | Archive a project, reversible for 30 days | workspace |
| GET | `/v1/projects/{id}/history` | List every change to a project | workspace |
| POST | `/v1/projects/search` | Search projects by field, date and tag | workspace |
| POST | `/v1/projects/bulk` | Create or change up to 500 projects | workspace |
| GET | `/v1/projects/export` | Download projects as CSV, up to 10,000 rows | workspace |
| GET | `/v1/projects/stats` | Count projects by status and by month | workspace |
| POST | `/v1/projects/{id}/restore` | Bring back one of the archived projects | workspace |
| GET | `/v1/members` | List members, newest first, 50 per page | workspace |
| POST | `/v1/members` | Create a member | workspace |
| GET | `/v1/members/{id}` | Fetch one member with its related records | workspace |
| PATCH | `/v1/members/{id}` | Change some fields of a member | workspace |
| DELETE | `/v1/members/{id}` | Archive a member, reversible for 30 days | workspace |
| GET | `/v1/members/{id}/history` | List every change to a member | workspace |
| POST | `/v1/members/search` | Search members by field, date and tag | workspace |
| POST | `/v1/members/bulk` | Create or change up to 500 members | workspace |
| GET | `/v1/members/export` | Download members as CSV, up to 10,000 rows | workspace |
| GET | `/v1/members/stats` | Count members by status and by month | workspace |
| POST | `/v1/members/{id}/restore` | Bring back one of the archived members | workspace |
| GET | `/v1/teams` | List teams, newest first, 50 per page | workspace |
| POST | `/v1/teams` | Create a team | workspace |
| GET | `/v1/teams/{id}` | Fetch one team with its related records | workspace |
| PATCH | `/v1/teams/{id}` | Change some fields of a team | workspace |
| DELETE | `/v1/teams/{id}` | Archive a team, reversible for 30 days | workspace |
| GET | `/v1/teams/{id}/history` | List every change to a team | workspace |
| POST | `/v1/teams/search` | Search teams by field, date and tag | workspace |
| POST | `/v1/teams/bulk` | Create or change up to 500 teams | workspace |
| GET | `/v1/teams/export` | Download teams as CSV, up to 10,000 rows | workspace |
| GET | `/v1/teams/stats` | Count teams by status and by month | workspace |
| POST | `/v1/teams/{id}/restore` | Bring back one of the archived teams | workspace |
| GET | `/v1/roles` | List roles, newest first, 50 per page | workspace |
| POST | `/v1/roles` | Create a role | workspace |
| GET | `/v1/roles/{id}` | Fetch one role with its related records | workspace |
| PATCH | `/v1/roles/{id}` | Change some fields of a role | workspace |
| DELETE | `/v1/roles/{id}` | Archive a role, reversible for 30 days | workspace |
| GET | `/v1/roles/{id}/history` | List every change to a role | workspace |
| POST | `/v1/roles/search` | Search roles by field, date and tag | workspace |
| POST | `/v1/roles/bulk` | Create or change up to 500 roles | workspace |
| GET | `/v1/roles/export` | Download roles as CSV, up to 10,000 rows | workspace |
| GET | `/v1/roles/stats` | Count roles by status and by month | workspace |
| POST | `/v1/roles/{id}/restore` | Bring back one of the archived roles | workspace |
| GET | `/v1/invitations` | List invitations, newest first, 50 per page | workspace |
| POST | `/v1/invitations` | Create an invitation | workspace |
| GET | `/v1/invitations/{id}` | Fetch one invitation with its related records | workspace |
| PATCH | `/v1/invitations/{id}` | Change some fields of an invitation | workspace |
| DELETE | `/v1/invitations/{id}` | Archive an invitation, reversible for 30 days | workspace |
| GET | `/v1/invitations/{id}/history` | List every change to an invitation | workspace |
| POST | `/v1/invitations/search` | Search invitations by field, date and tag | workspace |
| POST | `/v1/invitations/bulk` | Create or change up to 500 invitations | workspace |
| GET | `/v1/invitations/export` | Download invitations as CSV, up to 10,000 rows | workspace |
| GET | `/v1/invitations/stats` | Count invitations by status and by month | workspace |
| POST | `/v1/invitations/{id}/restore` | Bring back one of the archived invitations | workspace |
| GET | `/v1/reports` | List reports, newest first, 50 per page | insights |
| POST | `/v1/reports` | Create a report | insights |
| GET | `/v1/reports/{id}` | Fetch one report with its related records | insights |
| PATCH | `/v1/reports/{id}` | Change some fields of a report | insights |
| DELETE | `/v1/reports/{id}` | Archive a report, reversible for 30 days | insights |
| GET | `/v1/reports/{id}/history` | List every change to a report | insights |
| POST | `/v1/reports/search` | Search reports by field, date and tag | insights |
| POST | `/v1/reports/bulk` | Create or change up to 500 reports | insights |
| GET | `/v1/reports/export` | Download reports as CSV, up to 10,000 rows | insights |
| GET | `/v1/reports/stats` | Count reports by status and by month | insights |
| POST | `/v1/reports/{id}/restore` | Bring back one of the archived reports | insights |
| GET | `/v1/dashboards` | List dashboards, newest first, 50 per page | insights |
| POST | `/v1/dashboards` | Create a dashboard | insights |
| GET | `/v1/dashboards/{id}` | Fetch one dashboard with its related records | insights |
| PATCH | `/v1/dashboards/{id}` | Change some fields of a dashboard | insights |
| DELETE | `/v1/dashboards/{id}` | Archive a dashboard, reversible for 30 days | insights |
| GET | `/v1/dashboards/{id}/history` | List every change to a dashboard | insights |
| POST | `/v1/dashboards/search` | Search dashboards by field, date and tag | insights |
| POST | `/v1/dashboards/bulk` | Create or change up to 500 dashboards | insights |
| GET | `/v1/dashboards/export` | Download dashboards as CSV, up to 10,000 rows | insights |
| GET | `/v1/dashboards/stats` | Count dashboards by status and by month | insights |
| POST | `/v1/dashboards/{id}/restore` | Bring back one of the archived dashboards | insights |
| GET | `/v1/exports` | List exports, newest first, 50 per page | insights |
| POST | `/v1/exports` | Create an export | insights |
| GET | `/v1/exports/{id}` | Fetch one export with its related records | insights |
| PATCH | `/v1/exports/{id}` | Change some fields of an export | insights |
| DELETE | `/v1/exports/{id}` | Archive an export, reversible for 30 days | insights |
| GET | `/v1/exports/{id}/history` | List every change to an export | insights |
| POST | `/v1/exports/search` | Search exports by field, date and tag | insights |
| POST | `/v1/exports/bulk` | Create or change up to 500 exports | insights |
| GET | `/v1/exports/export` | Download exports as CSV, up to 10,000 rows | insights |
| GET | `/v1/exports/stats` | Count exports by status and by month | insights |
| POST | `/v1/exports/{id}/restore` | Bring back one of the archived exports | insights |
| GET | `/v1/imports` | List imports, newest first, 50 per page | data |
| POST | `/v1/imports` | Create an import | data |
| GET | `/v1/imports/{id}` | Fetch one import with its related records | data |
| PATCH | `/v1/imports/{id}` | Change some fields of an import | data |
| DELETE | `/v1/imports/{id}` | Archive an import, reversible for 30 days | data |
| GET | `/v1/imports/{id}/history` | List every change to an import | data |
| POST | `/v1/imports/search` | Search imports by field, date and tag | data |
| POST | `/v1/imports/bulk` | Create or change up to 500 imports | data |
| GET | `/v1/imports/export` | Download imports as CSV, up to 10,000 rows | data |
| GET | `/v1/imports/stats` | Count imports by status and by month | data |
| POST | `/v1/imports/{id}/restore` | Bring back one of the archived imports | data |
| GET | `/v1/webhooks` | List webhooks, newest first, 50 per page | platform |
| POST | `/v1/webhooks` | Create a webhook | platform |
| GET | `/v1/webhooks/{id}` | Fetch one webhook with its related records | platform |
| PATCH | `/v1/webhooks/{id}` | Change some fields of a webhook | platform |
| DELETE | `/v1/webhooks/{id}` | Archive a webhook, reversible for 30 days | platform |
| GET | `/v1/webhooks/{id}/history` | List every change to a webhook | platform |
| POST | `/v1/webhooks/search` | Search webhooks by field, date and tag | platform |
| POST | `/v1/webhooks/bulk` | Create or change up to 500 webhooks | platform |
| GET | `/v1/webhooks/export` | Download webhooks as CSV, up to 10,000 rows | platform |
| GET | `/v1/webhooks/stats` | Count webhooks by status and by month | platform |
| POST | `/v1/webhooks/{id}/restore` | Bring back one of the archived webhooks | platform |
| GET | `/v1/events` | List events, newest first, 50 per page | platform |
| POST | `/v1/events` | Create an event | platform |
| GET | `/v1/events/{id}` | Fetch one event with its related records | platform |
| PATCH | `/v1/events/{id}` | Change some fields of an event | platform |
| DELETE | `/v1/events/{id}` | Archive an event, reversible for 30 days | platform |
| GET | `/v1/events/{id}/history` | List every change to an event | platform |
| POST | `/v1/events/search` | Search events by field, date and tag | platform |
| POST | `/v1/events/bulk` | Create or change up to 500 events | platform |
| GET | `/v1/events/export` | Download events as CSV, up to 10,000 rows | platform |
| GET | `/v1/events/stats` | Count events by status and by month | platform |
| POST | `/v1/events/{id}/restore` | Bring back one of the archived events | platform |
| GET | `/v1/files` | List files, newest first, 50 per page | data |
| POST | `/v1/files` | Create a file | data |
| GET | `/v1/files/{id}` | Fetch one file with its related records | data |
| PATCH | `/v1/files/{id}` | Change some fields of a file | data |
| DELETE | `/v1/files/{id}` | Archive a file, reversible for 30 days | data |
| GET | `/v1/files/{id}/history` | List every change to a file | data |
| POST | `/v1/files/search` | Search files by field, date and tag | data |
| POST | `/v1/files/bulk` | Create or change up to 500 files | data |
| GET | `/v1/files/export` | Download files as CSV, up to 10,000 rows | data |
| GET | `/v1/files/stats` | Count files by status and by month | data |
| POST | `/v1/files/{id}/restore` | Bring back one of the archived files | data |
| GET | `/v1/comments` | List comments, newest first, 50 per page | collaboration |
| POST | `/v1/comments` | Create a comment | collaboration |
| GET | `/v1/comments/{id}` | Fetch one comment with its related records | collaboration |
| PATCH | `/v1/comments/{id}` | Change some fields of a comment | collaboration |
| DELETE | `/v1/comments/{id}` | Archive a comment, reversible for 30 days | collaboration |
| GET | `/v1/comments/{id}/history` | List every change to a comment | collaboration |
| POST | `/v1/comments/search` | Search comments by field, date and tag | collaboration |
| POST | `/v1/comments/bulk` | Create or change up to 500 comments | collaboration |
| GET | `/v1/comments/export` | Download comments as CSV, up to 10,000 rows | collaboration |
| GET | `/v1/comments/stats` | Count comments by status and by month | collaboration |
| POST | `/v1/comments/{id}/restore` | Bring back one of the archived comments | collaboration |
| GET | `/v1/notifications` | List notifications, newest first, 50 per page | collaboration |
| POST | `/v1/notifications` | Create a notification | collaboration |
| GET | `/v1/notifications/{id}` | Fetch one notification with its related records | collaboration |
| PATCH | `/v1/notifications/{id}` | Change some fields of a notification | collaboration |
| DELETE | `/v1/notifications/{id}` | Archive a notification, reversible for 30 days | collaboration |
| GET | `/v1/notifications/{id}/history` | List every change to a notification | collaboration |
| POST | `/v1/notifications/search` | Search notifications by field, date and tag | collaboration |
| POST | `/v1/notifications/bulk` | Create or change up to 500 notifications | collaboration |
| GET | `/v1/notifications/export` | Download notifications as CSV, up to 10,000 rows | collaboration |
| GET | `/v1/notifications/stats` | Count notifications by status and by month | collaboration |
| POST | `/v1/notifications/{id}/restore` | Bring back one of the archived notifications | collaboration |
| GET | `/v1/tags` | List tags, newest first, 50 per page | data |
| POST | `/v1/tags` | Create a tag | data |
| GET | `/v1/tags/{id}` | Fetch one tag with its related records | data |
| PATCH | `/v1/tags/{id}` | Change some fields of a tag | data |
| DELETE | `/v1/tags/{id}` | Archive a tag, reversible for 30 days | data |
| GET | `/v1/tags/{id}/history` | List every change to a tag | data |
| POST | `/v1/tags/search` | Search tags by field, date and tag | data |
| POST | `/v1/tags/bulk` | Create or change up to 500 tags | data |
| GET | `/v1/tags/export` | Download tags as CSV, up to 10,000 rows | data |
| GET | `/v1/tags/stats` | Count tags by status and by month | data |
| POST | `/v1/tags/{id}/restore` | Bring back one of the archived tags | data |
| GET | `/v1/audit-entries` | List audit entries, newest first, 50 per page | platform |
| POST | `/v1/audit-entries` | Create an audit entry | platform |
| GET | `/v1/audit-entries/{id}` | Fetch one audit entry with its related records | platform |
| PATCH | `/v1/audit-entries/{id}` | Change some fields of an audit entry | platform |
| DELETE | `/v1/audit-entries/{id}` | Archive an audit entry, reversible for 30 days | platform |
| GET | `/v1/audit-entries/{id}/history` | List every change to an audit entry | platform |
| POST | `/v1/audit-entries/search` | Search audit entries by field, date and tag | platform |
| POST | `/v1/audit-entries/bulk` | Create or change up to 500 audit entries | platform |
| GET | `/v1/audit-entries/export` | Download audit entries as CSV, up to 10,000 rows | platform |
| GET | `/v1/audit-entries/stats` | Count audit entries by status and by month | platform |
| POST | `/v1/audit-entries/{id}/restore` | Bring back one of the archived audit entries | platform |
| GET | `/v1/tax-rates` | List tax rates, newest first, 50 per page | billing |
| POST | `/v1/tax-rates` | Create a tax rate | billing |
| GET | `/v1/tax-rates/{id}` | Fetch one tax rate with its related records | billing |
| PATCH | `/v1/tax-rates/{id}` | Change some fields of a tax rate | billing |
| DELETE | `/v1/tax-rates/{id}` | Archive a tax rate, reversible for 30 days | billing |
| GET | `/v1/tax-rates/{id}/history` | List every change to a tax rate | billing |
| POST | `/v1/tax-rates/search` | Search tax rates by field, date and tag | billing |
| POST | `/v1/tax-rates/bulk` | Create or change up to 500 tax rates | billing |
| GET | `/v1/tax-rates/export` | Download tax rates as CSV, up to 10,000 rows | billing |
| GET | `/v1/tax-rates/stats` | Count tax rates by status and by month | billing |
| POST | `/v1/tax-rates/{id}/restore` | Bring back one of the archived tax rates | billing |
| GET | `/v1/addresses` | List addresses, newest first, 50 per page | accounts |
| POST | `/v1/addresses` | Create an address | accounts |
| GET | `/v1/addresses/{id}` | Fetch one address with its related records | accounts |
| PATCH | `/v1/addresses/{id}` | Change some fields of an address | accounts |
| DELETE | `/v1/addresses/{id}` | Archive an address, reversible for 30 days | accounts |
| GET | `/v1/addresses/{id}/history` | List every change to an address | accounts |
| POST | `/v1/addresses/search` | Search addresses by field, date and tag | accounts |
| POST | `/v1/addresses/bulk` | Create or change up to 500 addresses | accounts |
| GET | `/v1/addresses/export` | Download addresses as CSV, up to 10,000 rows | accounts |
| GET | `/v1/addresses/stats` | Count addresses by status and by month | accounts |
| POST | `/v1/addresses/{id}/restore` | Bring back one of the archived addresses | accounts |
| GET | `/v1/contacts` | List contacts, newest first, 50 per page | accounts |
| POST | `/v1/contacts` | Create a contact | accounts |
| GET | `/v1/contacts/{id}` | Fetch one contact with its related records | accounts |
| PATCH | `/v1/contacts/{id}` | Change some fields of a contact | accounts |
| DELETE | `/v1/contacts/{id}` | Archive a contact, reversible for 30 days | accounts |
| GET | `/v1/contacts/{id}/history` | List every change to a contact | accounts |
| POST | `/v1/contacts/search` | Search contacts by field, date and tag | accounts |
| POST | `/v1/contacts/bulk` | Create or change up to 500 contacts | accounts |
| GET | `/v1/contacts/export` | Download contacts as CSV, up to 10,000 rows | accounts |
| GET | `/v1/contacts/stats` | Count contacts by status and by month | accounts |
| POST | `/v1/contacts/{id}/restore` | Bring back one of the archived contacts | accounts |
| GET | `/v1/orders` | List orders, newest first, 50 per page | commerce |
| POST | `/v1/orders` | Create an order | commerce |
| GET | `/v1/orders/{id}` | Fetch one order with its related records | commerce |
| PATCH | `/v1/orders/{id}` | Change some fields of an order | commerce |
| DELETE | `/v1/orders/{id}` | Archive an order, reversible for 30 days | commerce |
| GET | `/v1/orders/{id}/history` | List every change to an order | commerce |
| POST | `/v1/orders/search` | Search orders by field, date and tag | commerce |
| POST | `/v1/orders/bulk` | Create or change up to 500 orders | commerce |
| GET | `/v1/orders/export` | Download orders as CSV, up to 10,000 rows | commerce |
| GET | `/v1/orders/stats` | Count orders by status and by month | commerce |
| POST | `/v1/orders/{id}/restore` | Bring back one of the archived orders | commerce |
| GET | `/v1/shipments` | List shipments, newest first, 50 per page | commerce |
| POST | `/v1/shipments` | Create a shipment | commerce |
| GET | `/v1/shipments/{id}` | Fetch one shipment with its related records | commerce |
| PATCH | `/v1/shipments/{id}` | Change some fields of a shipment | commerce |
| DELETE | `/v1/shipments/{id}` | Archive a shipment, reversible for 30 days | commerce |
| GET | `/v1/shipments/{id}/history` | List every change to a shipment | commerce |
| POST | `/v1/shipments/search` | Search shipments by field, date and tag | commerce |
| POST | `/v1/shipments/bulk` | Create or change up to 500 shipments | commerce |
| GET | `/v1/shipments/export` | Download shipments as CSV, up to 10,000 rows | commerce |
| GET | `/v1/shipments/stats` | Count shipments by status and by month | commerce |
| POST | `/v1/shipments/{id}/restore` | Bring back one of the archived shipments | commerce |
| GET | `/v1/carts` | List carts, newest first, 50 per page | commerce |
| POST | `/v1/carts` | Create a cart | commerce |
| GET | `/v1/carts/{id}` | Fetch one cart with its related records | commerce |
| PATCH | `/v1/carts/{id}` | Change some fields of a cart | commerce |
| DELETE | `/v1/carts/{id}` | Archive a cart, reversible for 30 days | commerce |
| GET | `/v1/carts/{id}/history` | List every change to a cart | commerce |
| POST | `/v1/carts/search` | Search carts by field, date and tag | commerce |
| POST | `/v1/carts/bulk` | Create or change up to 500 carts | commerce |
| GET | `/v1/carts/export` | Download carts as CSV, up to 10,000 rows | commerce |
| GET | `/v1/carts/stats` | Count carts by status and by month | commerce |
| POST | `/v1/carts/{id}/restore` | Bring back one of the archived carts | commerce |
| GET | `/v1/returns` | List returns, newest first, 50 per page | commerce |
| POST | `/v1/returns` | Create a return | commerce |
| GET | `/v1/returns/{id}` | Fetch one return with its related records | commerce |
| PATCH | `/v1/returns/{id}` | Change some fields of a return | commerce |
| DELETE | `/v1/returns/{id}` | Archive a return, reversible for 30 days | commerce |
| GET | `/v1/returns/{id}/history` | List every change to a return | commerce |
| POST | `/v1/returns/search` | Search returns by field, date and tag | commerce |
| POST | `/v1/returns/bulk` | Create or change up to 500 returns | commerce |
| GET | `/v1/returns/export` | Download returns as CSV, up to 10,000 rows | commerce |
| GET | `/v1/returns/stats` | Count returns by status and by month | commerce |
| POST | `/v1/returns/{id}/restore` | Bring back one of the archived returns | commerce |
| GET | `/v1/warehouses` | List warehouses, newest first, 50 per page | commerce |
| POST | `/v1/warehouses` | Create a warehouse | commerce |
| GET | `/v1/warehouses/{id}` | Fetch one warehouse with its related records | commerce |
| PATCH | `/v1/warehouses/{id}` | Change some fields of a warehouse | commerce |
| DELETE | `/v1/warehouses/{id}` | Archive a warehouse, reversible for 30 days | commerce |
| GET | `/v1/warehouses/{id}/history` | List every change to a warehouse | commerce |
| POST | `/v1/warehouses/search` | Search warehouses by field, date and tag | commerce |
| POST | `/v1/warehouses/bulk` | Create or change up to 500 warehouses | commerce |
| GET | `/v1/warehouses/export` | Download warehouses as CSV, up to 10,000 rows | commerce |
| GET | `/v1/warehouses/stats` | Count warehouses by status and by month | commerce |
| POST | `/v1/warehouses/{id}/restore` | Bring back one of the archived warehouses | commerce |
| GET | `/v1/suppliers` | List suppliers, newest first, 50 per page | commerce |
| POST | `/v1/suppliers` | Create a supplier | commerce |
| GET | `/v1/suppliers/{id}` | Fetch one supplier with its related records | commerce |
| PATCH | `/v1/suppliers/{id}` | Change some fields of a supplier | commerce |
| DELETE | `/v1/suppliers/{id}` | Archive a supplier, reversible for 30 days | commerce |
| GET | `/v1/suppliers/{id}/history` | List every change to a supplier | commerce |
| POST | `/v1/suppliers/search` | Search suppliers by field, date and tag | commerce |
| POST | `/v1/suppliers/bulk` | Create or change up to 500 suppliers | commerce |
| GET | `/v1/suppliers/export` | Download suppliers as CSV, up to 10,000 rows | commerce |
| GET | `/v1/suppliers/stats` | Count suppliers by status and by month | commerce |
| POST | `/v1/suppliers/{id}/restore` | Bring back one of the archived suppliers | commerce |
| GET | `/v1/templates` | List templates, newest first, 50 per page | content |
| POST | `/v1/templates` | Create a template | content |
| GET | `/v1/templates/{id}` | Fetch one template with its related records | content |
| PATCH | `/v1/templates/{id}` | Change some fields of a template | content |
| DELETE | `/v1/templates/{id}` | Archive a template, reversible for 30 days | content |
| GET | `/v1/templates/{id}/history` | List every change to a template | content |
| POST | `/v1/templates/search` | Search templates by field, date and tag | content |
| POST | `/v1/templates/bulk` | Create or change up to 500 templates | content |
| GET | `/v1/templates/export` | Download templates as CSV, up to 10,000 rows | content |
| GET | `/v1/templates/stats` | Count templates by status and by month | content |
| POST | `/v1/templates/{id}/restore` | Bring back one of the archived templates | content |
| GET | `/v1/pages` | List pages, newest first, 50 per page | content |
| POST | `/v1/pages` | Create a page | content |
| GET | `/v1/pages/{id}` | Fetch one page with its related records | content |
| PATCH | `/v1/pages/{id}` | Change some fields of a page | content |
| DELETE | `/v1/pages/{id}` | Archive a page, reversible for 30 days | content |
| GET | `/v1/pages/{id}/history` | List every change to a page | content |
| POST | `/v1/pages/search` | Search pages by field, date and tag | content |
| POST | `/v1/pages/bulk` | Create or change up to 500 pages | content |
| GET | `/v1/pages/export` | Download pages as CSV, up to 10,000 rows | content |
| GET | `/v1/pages/stats` | Count pages by status and by month | content |
| POST | `/v1/pages/{id}/restore` | Bring back one of the archived pages | content |
| GET | `/v1/locales` | List locales, newest first, 50 per page | content |
| POST | `/v1/locales` | Create a locale | content |
| GET | `/v1/locales/{id}` | Fetch one locale with its related records | content |
| PATCH | `/v1/locales/{id}` | Change some fields of a locale | content |
| DELETE | `/v1/locales/{id}` | Archive a locale, reversible for 30 days | content |
| GET | `/v1/locales/{id}/history` | List every change to a locale | content |
| POST | `/v1/locales/search` | Search locales by field, date and tag | content |
| POST | `/v1/locales/bulk` | Create or change up to 500 locales | content |
| GET | `/v1/locales/export` | Download locales as CSV, up to 10,000 rows | content |
| GET | `/v1/locales/stats` | Count locales by status and by month | content |
| POST | `/v1/locales/{id}/restore` | Bring back one of the archived locales | content |
| GET | `/v1/surveys` | List surveys, newest first, 50 per page | insights |
| POST | `/v1/surveys` | Create a survey | insights |
| GET | `/v1/surveys/{id}` | Fetch one survey with its related records | insights |
| PATCH | `/v1/surveys/{id}` | Change some fields of a survey | insights |
| DELETE | `/v1/surveys/{id}` | Archive a survey, reversible for 30 days | insights |
| GET | `/v1/surveys/{id}/history` | List every change to a survey | insights |
| POST | `/v1/surveys/search` | Search surveys by field, date and tag | insights |
| POST | `/v1/surveys/bulk` | Create or change up to 500 surveys | insights |
| GET | `/v1/surveys/export` | Download surveys as CSV, up to 10,000 rows | insights |
| GET | `/v1/surveys/stats` | Count surveys by status and by month | insights |
| POST | `/v1/surveys/{id}/restore` | Bring back one of the archived surveys | insights |

## Data safety

- Check that the caller may see a record before you return it. A valid session is not enough.
- Never log request bodies. They contain customer data.
- Write migrations so that the previous release still runs against the new schema.
- Ask the database owners before you add an index to a table with more than a million rows.
