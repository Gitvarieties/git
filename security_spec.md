# Git Varieties Security Specification

## 1. Data Invariants
1. **Admin Exclusivity**: Only an authenticated Google user with `email == 'gitvarieties@gmail.com'` and `email_verified == true` may create, update, or delete products, or read, list, update, or delete customer orders.
2. **PII Isolation**: Customer order PII (`customerName`, `customerPhone`, `deliveryAddress`) is never readable or listable by anonymous users or non-admin authenticated accounts.
3. **Strict Catalog Integrity**: Every product must have an allowed category (`Ankara`, `Lace`, `Aso-Oke`, `Ready-to-wear`, `Accessories`), positive Naira price, bounded string lengths, and server-verified timestamps (`request.time`).
4. **Order Integrity**: Newly submitted orders must start in `status == 'pending'`, contain 1..30 valid line items, enforce `totalNgn == subtotalNgn + deliveryFeeNgn`, and match `request.time`.
5. **Terminal State Protection**: Orders in `'delivered'` or `'cancelled'` terminal states cannot be altered except by the verified Admin (`gitvarieties@gmail.com`).

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Product Create**: Guest attempts `setDoc(doc(db, 'products', 'p1'), validProduct)`.
2. **Non-Admin Google Account Product Edit**: User `other@gmail.com` attempts `updateDoc` on a product.
3. **Unverified Email Spoof**: Token with `email: 'gitvarieties@gmail.com'` and `email_verified: false` attempts product write or order list.
4. **Shadow Field Injection on Product**: Admin attempts to add `{ isVerified: true }` extra field to `/products/{productId}`.
5. **Path ID Poisoning**: Document ID exceeding 128 chars or containing invalid symbols (`../evil`).
6. **Negative / Zero Price Poisoning**: Product create with `priceNgn: -5000`.
7. **Unauthorized Order Read/List**: Non-admin user attempts `getDocs(collection(db, 'orders'))` to scrape customer phone numbers and Lagos addresses.
8. **Order Status Bypass on Create**: Customer submits an order with `status: 'delivered'` or `'confirmed'`.
9. **Total Tampering**: Customer submits order where `totalNgn != subtotalNgn + deliveryFeeNgn`.
10. **Client Timestamp Spoofing**: Payload attempts to forge `createdAt` different from `request.time`.
11. **Unbounded Array / Payload Exhaustion**: Order submitted with >30 items or >250 char address or >800 char image URL.
12. **Shadow Field Injection on Order**: Order create includes unapproved `discountOverride: 100` key.
