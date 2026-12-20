# Can We Achieve Multi-AZ with a Single Public IP?

Here we need to distinguish two requirements.

## Option A: One EC2 + One Elastic IP

**Single point of failure**

```text
Route 53
    |
    v
Elastic IP (Single IP)
    |
    v
EC2 – AZ-A
    |
    +-- NGINX
    +-- Angular
    +-- Node.js
    +-- PostgreSQL
```

This works, but if AZ-A fails, your entire application becomes unavailable.

It is suitable for development, demonstrations and smaller deployments, but not ideal for enterprise high availability.
