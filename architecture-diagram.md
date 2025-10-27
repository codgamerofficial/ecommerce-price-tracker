# System Architecture Diagram

```mermaid
graph TB
    subgraph "Client Layer"
        A[React Frontend]
        A1[Price Dashboard]
        A2[Historical Charts]
        A3[Comparison Tables]
        A4[Filtering/Sorting]
        A5[Dark/Light Mode]
    end

    subgraph "API Gateway"
        B[Express.js API]
        B1[Authentication Middleware]
        B2[Rate Limiting]
        B3[Error Handling]
    end

    subgraph "Business Logic Layer"
        C[Scraping Service]
        D[Alert Service]
        E[Data Processing]
        F[User Management]
    end

    subgraph "Data Layer"
        G[MongoDB Database]
        G1[Prices Collection]
        G2[Users Collection]
        G3[Alerts Collection]
        G4[Scraping Logs]
    end

    subgraph "External Services"
        H[Target Websites]
        I[Email/SMS Service]
        J[Monitoring Tools]
    end

    A --> B
    B --> C
    B --> D
    B --> F
    C --> G
    D --> G
    E --> G
    F --> G
    C --> H
    D --> I
    B --> J
    A --> J

    style A fill:#e1f5fe
    style B fill:#f3e5f5
    style C fill:#e8f5e8
    style D fill:#e8f5e8
    style E fill:#e8f5e8
    style F fill:#e8f5e8
    style G fill:#fff3e0
    style H fill:#ffebee
    style I fill:#ffebee
    style J fill:#ffebee
```

## Architecture Overview
- **Client Layer**: Responsive React SPA with component-based UI
- **API Gateway**: Express.js server handling requests, auth, and rate limiting
- **Business Logic**: Services for scraping, alerts, data processing, and user management
- **Data Layer**: MongoDB for flexible, scalable data storage
- **External Services**: Website scraping targets and notification systems

This layered architecture ensures separation of concerns, scalability, and maintainability.