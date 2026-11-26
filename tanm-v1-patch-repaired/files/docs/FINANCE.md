# Financial architecture

Giving and partnership are **separate**. Registering, or giving, never makes anyone a partner. A commitment never creates debt.

```
Giving Intent -> Payment Transaction -> Giving Record -> Receipt
```

## Online giving (Paystack)

1. `POST /giving/intents` validates the amount (NGN 100 to 100,000,000, at most 2 decimals) and purpose, then **stores the intent and a PENDING payment transaction first**, and only then asks Paystack for a hosted checkout URL. A webhook can therefore never arrive for an unknown reference. If Paystack cannot be reached the transaction is marked FAILED. TANM never sees card data.
2. The donor pays on Paystack.
3. **Trusted confirmation only.** Two paths, one settlement function:
   - the signed webhook `POST /payments/webhooks/paystack`;
   - the return page, which makes the API ask Paystack.
   In both cases the amount, currency and status we act on come from **Paystack's verify endpoint**, never from the webhook body or the browser.
4. Settlement requires status `success` **and** matching amount **and** matching currency. A mismatch flags the transaction `FLAGGED` and creates no gift.
5. In **one database transaction**: claim the payment (`PENDING|FAILED -> SUCCESS`, compare-and-set), create the `VERIFIED` electronic giving record, create the receipt (`TANM-YYYY-000001`, atomic counter), update the intent, write the **mandatory audit entry** and the in-app notification. If any step fails, none of it is kept. Email is sent only after commit.

### Webhook reliability
- The signature (HMAC-SHA512) is verified against the **original raw body** before anything is stored.
- Each delivery is stored once (`eventKey` unique) with a state: `RECEIVED -> PROCESSING -> PROCESSED | FAILED`, an attempt counter and a 2-minute processing lease.
- An event becomes `PROCESSED` only **after** its business transaction succeeded. A failure marks it `FAILED` and returns an error, so Paystack redelivers and processing resumes.
- A duplicate of a `PROCESSED` event is acknowledged with no effect. A duplicate while another delivery holds the lease gets a retry-later response. An expired lease (crashed worker) is taken over.
- The same payment arriving under a different event id is recognised as already settled.
- A payment that failed can still settle later if the customer retries and pays on the same checkout.
- Unknown references (for example another product on the same Paystack account) are acknowledged and ignored. Events other than `charge.success` are acknowledged and ignored.

## Manual giving (bank transfer, cash)
- Only **active partners** can record one. Amount, date (not future), purpose, method, reference, optional private proof (5 MB image/PDF), notes.
- Status `PENDING_VERIFICATION`: visible to the donor, **never counted** in totals, statements or reports, no receipt.
- A Finance Officer verifies, rejects, or requests correction (notes required for the last two). Nobody can review a record they submitted or donated.
- Verifying issues the receipt in the same transaction as the status change and its audit entry.

## Corrections
`PATCH /admin/giving/records/:id` needs `finance.correct_giving` and a reason; provider-confirmed amounts/dates cannot change; previous and new values are audited in the same transaction; concurrent edits are detected. There is **no delete endpoint** for giving data.

## Not built (needs a business decision)
Refunds, chargebacks and reversals of recognised giving. Paystack `refund.*` and `charge.dispute.*` events are acknowledged but **ignored**: finance must handle them manually. See `UNRESOLVED-ISSUES.md` U-01.
