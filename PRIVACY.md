# Privacy Policy

**RLSClamp**: VS Code / Open VSX extension and local MCP server
Publisher: RLSClamp (vibeshield-sec)
Last updated: December 16, 2026

## Summary

- RLSClamp runs entirely on your machine. Your source code, SQL, `.env` files and scan results are never sent to us or to anyone else.
- There is no telemetry, analytics, crash reporting or tracking.
- The software makes only one kind of network request: optional Pro license activation and validation calls to Polar.sh.
- Purchases are handled by Polar.sh as Merchant of Record.

## Who we are

RLSClamp is the data controller for the limited personal data described below.

Contact: hello.vibeshield@proton.me

## What happens on your machine

Scanning uses a PostgreSQL parser compiled to WebAssembly (`@libpg-query/parser`) and the TypeScript compiler AST. The extension and MCP server read files in the workspace you open (SQL migrations, TypeScript files, Supabase config) and process them in memory on your device.

Findings, fix migrations, pgTAP tests and Markdown/HTML reports are written only to your local disk. We do not run any server that receives your code or your results.

### MCP server and AI clients

The MCP server runs as a local process. It returns findings to the MCP client that called it (for example Cursor, Windsurf or Claude Code). Findings can include file paths, table and policy names, and SQL excerpts.

Your AI client may send that output to its model provider as part of your conversation. That transfer is controlled by your AI client and its provider, not by RLSClamp. If this matters for your project, check your client's privacy settings before you use the MCP server.

## Personal data we process

### 1. License activation and validation (Pro only)

When you enter a Pro license key, the software sends HTTPS requests directly to Polar.sh's public Customer Portal API:

- `POST https://api.polar.sh/v1/customer-portal/license-keys/activate`
- `POST https://api.polar.sh/v1/customer-portal/license-keys/validate`
- `POST https://api.polar.sh/v1/customer-portal/license-keys/deactivate` (when you run `RLSClamp: Clear License` to release this machine's activation slot)


These requests contain only:

- your license key
- RLSClamp's Polar organization ID (it identifies the product, not you)
- a fixed generic label ("RLSClamp (IDE)" — no hostname or device identifier) and the activation ID that Polar returns

As with any HTTPS request, Polar also receives your IP address. No content from your workspace is ever included.

- **Purpose:** confirm that the license is valid and enforce the limit of 3 device activations.
- **Legal basis:** performance of a contract (GDPR Art. 6(1)(b)).
- **Storage:** the license key and activation ID are stored locally on your device. Polar.sh stores the activation records. We can see them in our Polar dashboard: the key, activation labels, timestamps and the linked customer.

The Free tier makes no network requests.

### 2. Purchases

Polar.sh is the Merchant of Record. Polar sells you the license, processes your payment, calculates and remits VAT or sales tax, and keeps the billing records. It does this as an independent controller under its own privacy policy: https://polar.sh/legal/privacy

From Polar we receive the order details we need to provide and support your license: name, email address, country, product, price paid and license status. We never receive your full card or bank details.

**Legal basis:** performance of a contract (Art. 6(1)(b)).

### 3. Support email

When you email hello.vibeshield@proton.me, we process your email address, your message and any attachments, only to answer you. The mailbox is hosted by Proton Mail (Proton AG, Switzerland).

**Legal basis:** performance of a contract for customers (Art. 6(1)(b)), and our legitimate interest in answering questions for everyone else (Art. 6(1)(f)).

Please do not send secrets, API keys or production data in support emails or GitHub issues.

### 4. GitHub, VS Code Marketplace and Open VSX

Downloads, ratings, reviews and issues are processed by those platforms under their own privacy policies. We see what they show publishers, such as aggregate install counts and the public profile of anyone who opens an issue.

## What we do not do

- No telemetry, analytics, cookies or advertising
- No selling or sharing of personal data
- No use of your code to train AI models
- No profiling or automated decision-making

## Retention

- **License and order records:** kept by Polar.sh for as long as the license exists and as long as tax law requires.
- **Support emails:** deleted 24 months after the conversation ends, unless we need them longer for a legal claim.
- - **Local data:** stays on your device until you delete it, run `RLSClamp: Clear License` (which also deactivates the device slot via Polar), or uninstall the extension.

## International transfers

Polar.sh may process data outside the EU/EEA, including in the United States, under the safeguards described in its privacy policy. Proton AG is in Switzerland, which has an EU adequacy decision.

## Your rights

Under the GDPR and UK GDPR, you have the right to access, correct, delete, restrict or export your personal data, and the right to object to processing. Email hello.vibeshield@proton.me and we will reply within one month. For billing data held by Polar.sh, you can also contact Polar directly.

You can also complain to the data protection authority in the EU/EEA country where you live or work.

## Children

RLSClamp is a developer tool and is not directed at children under 16.

## Changes

Changes to this policy are published in this file. The full history is in the repository's commit log. Material changes are noted in the release notes.

## Contact

hello.vibeshield@proton.me
