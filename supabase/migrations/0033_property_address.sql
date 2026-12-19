-- Job To Go · 0033 · Property address on quotes, jobs and invoices
-- The address picked on the client card of a new quote (one of the client's
-- properties or an address from one of the client's requests) is kept on the
-- quote and copied to the job and the invoice made from it, as in Jobber.
-- Empty means "not chosen": pages fall back to the client's primary property.

alter table quotes add column if not exists property_address text not null default '';
alter table jobs add column if not exists property_address text not null default '';
alter table invoices add column if not exists property_address text not null default '';
