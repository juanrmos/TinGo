# ADR-014: checked single-proxy Node ingress

Status: implemented locally, 2026-10-24. Deployment acceptance is pending.

## Context

The installed Astro Node adapter uses forwarded headers while constructing the
request and client address. The private HTTP boundary therefore rejects forwarded
identity headers. Accepting them inside authentication would not establish which
socket actually supplied them. Connected HTTPS deployments need a trusted peer
boundary before adapter request construction.

## Decision

Add an optional middleware build and native Node entry. It checks the socket peer,
exact canonical Host, request target and single-hop forwarding contract before
calling Astro. An exact configured proxy IP may supply exactly one visitor IP
and HTTPS scheme. Forwarded identity is removed before Astro and the canonical
visitor address is passed through server-only `locals.transportPeer`. Existing
direct development/standalone behavior remains the default.

The middleware artifact includes an exact Astro domain allowlist and private
origin metadata. Startup rejects mismatched build/runtime modes or origins before
listening. The native entry serves only the existing application asset patterns
and five installation assets, with containment, MIME and cache checks.

```mermaid
flowchart LR
  V[Browser] --> P[Configured HTTPS proxy]
  P --> N[Node socket and header validation]
  N --> A[Astro middleware and server locals]
  A --> H[Existing session and CSRF boundary]
  H --> D[Restricted application services]
```

## Alternatives and consequences

Trusting `Astro.clientAddress` or a browser-supplied forwarding flag was rejected:
neither proves the TCP peer. A generic proxy-chain/CIDR resolver was deferred
because the actual deployed chain is unverified. The exact single-proxy contract
is deliberately narrower and fails closed when extra hops or headers appear.

Middleware mode requires an application-owned static asset handler; the small
allowlist here preserves the current public asset contract without introducing
a server framework or dependency. Range/gzip handling and arbitrary public files
are not added. The pinned adapter's Host parsing does not support bracketed IPv6
origin hosts for this path, so middleware build/runtime origins use DNS or IPv4.
Visitor and proxy IPs may still be IPv6 and mapped IPv4 is canonicalized.

Real ingress topology, IP stability, header replacement and network isolation
must be verified before enabling the mode. There is no production proxy change,
certificate installation or deployment in this decision. Rollback rebuilds the
default standalone artifact and removes optional proxy/middleware configuration.

See [contract, operation and executed verification](../05-delivery/deployment/trusted-ingress.md).
