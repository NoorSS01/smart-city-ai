# Security Requirements

## Authentication
Use JWT based authentication.

Requirements:
- Access token expiration: 15 minutes
- Refresh tokens supported

## Authorization
Role Based Access Control (RBAC)

Roles:
- Admin
- User

## Input Validation
All API inputs must be validated using a schema validator.

Prevent:
- SQL Injection
- XSS
- Command Injection

## API Protection
- Rate limiting
- Request size limits
- API logging

## Secrets Management
Environment variables must be used.

Never store:
- API keys
- database passwords
- secrets

## Dependency Security
Use dependency vulnerability scanners.

## Instructions for Implementer Agent
Implement all security protections described above.