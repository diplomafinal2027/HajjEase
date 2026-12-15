update packages
   set price_minor = round(price_minor::numeric * 92.01)::integer,
       currency = 'INR'
 where currency = 'USD';

alter table packages alter column currency set default 'INR';
alter table bookings alter column currency set default 'INR';
alter table payments alter column currency set default 'INR';
