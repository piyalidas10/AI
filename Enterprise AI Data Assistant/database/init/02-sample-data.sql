INSERT INTO banking_demo.customers
    (customer_id, customer_name, city, status)
VALUES
    (101, 'Rahul', 'Kolkata', 'ACTIVE'),
    (102, 'Priya', 'Kolkata', 'ACTIVE'),
    (103, 'Amit', 'Mumbai', 'ACTIVE'),
    (104, 'Sneha', 'Delhi', 'INACTIVE'),
    (105, 'Arjun', 'Kolkata', 'ACTIVE'),
    (106, 'Maya', 'Bengaluru', 'ACTIVE'),
    (107, 'Rohan', 'Mumbai', 'INACTIVE'),
    (108, 'Ananya', 'Chennai', 'ACTIVE');

INSERT INTO banking_demo.accounts
    (account_id, customer_id, account_type, balance)
VALUES
    (501, 101, 'SAVINGS', 75000),
    (502, 102, 'CURRENT', 85000),
    (503, 103, 'SAVINGS', 30000),
    (504, 104, 'SAVINGS', 12000),
    (505, 105, 'SAVINGS', 65000),
    (506, 106, 'CURRENT', 125000),
    (507, 107, 'SAVINGS', 18000),
    (508, 108, 'SAVINGS', 54000);

INSERT INTO banking_demo.transactions
    (transaction_id, account_id, amount, transaction_type, transaction_date)
VALUES
    (9001, 501, 5000, 'CREDIT', '2026-11-01'),
    (9002, 501, 1200, 'DEBIT', '2026-11-03'),
    (9003, 502, 7000, 'CREDIT', '2026-11-04'),
    (9004, 503, 2000, 'DEBIT', '2026-11-05'),
    (9005, 505, 3000, 'CREDIT', '2026-11-06');
