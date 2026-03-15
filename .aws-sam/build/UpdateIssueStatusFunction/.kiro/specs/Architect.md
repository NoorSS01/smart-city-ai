# System Architecture Specification

## Project Overview
Describe the purpose of the system.

## Tech Stack
Frontend:
Backend:
Database:
Infrastructure:

## Architecture Pattern
Example:
- Monolith
- Microservices
- Modular architecture

Explain why this architecture was chosen.

## Folder Structure

/project
/src
/controllers
/services
/models
/routes
/utils
/config

## API Design

### Example Endpoint

GET /api/users

Response:
{
  id: string
  name: string
  email: string
}

## Database Schema

Users
- id
- name
- email
- password_hash
- created_at

## Scalability Considerations
- caching
- load balancing
- async tasks

## Instructions for Implementer Agent
Implement the architecture exactly as defined above.