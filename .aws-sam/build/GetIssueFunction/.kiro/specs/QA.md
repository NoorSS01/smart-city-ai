# Testing Strategy

## Unit Testing

Test:
- services
- utility functions
- business logic

Coverage target:
80% minimum

## Integration Tests

Test:
- API endpoints
- database interactions

Example:

POST /api/users
Should create a user.

## Edge Case Tests

Test cases:
- empty inputs
- invalid email
- duplicate users
- unauthorized access

## Error Handling Tests

Ensure APIs return proper status codes.

Examples:
400 Bad Request
401 Unauthorized
404 Not Found

## Instructions for Implementer Agent
Create automated tests based on the above testing strategy.