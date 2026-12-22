-- Job To Go · 0038 · "Payment link" as a payment method (field app › Collect Payment).

alter table payments drop constraint if exists payments_method_check;
alter table payments add constraint payments_method_check
  check (method in ('bank_transfer', 'card', 'cash', 'cheque', 'paypal', 'stripe', 'payment_link', 'other'));
