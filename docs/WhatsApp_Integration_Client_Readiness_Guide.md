# Official WhatsApp Business Cloud API Integration
## Client Readiness & Verification Checklist

**Prepared by:** Befirst Enterprises — MyTask CRM Platform  
**Document Version:** 1.0 (Enterprise Edition)  
**Target Audience:** Organization Super Admins, IT Managers, and Business Owners  

---

## 1. Executive Summary & Architecture

This guide assists your organization in preparing and verifying all required Meta (Facebook) assets for the **Official WhatsApp Business Cloud API Integration** with **MyTask CRM**.

### What This Integration Enables
1. **Automated Document Expiry Alerts**: Pre-alerts automatically dispatched to your corporate and individual clients at 7, 3, and 1 days before their Trade Licenses, Visas, Establishment Cards, and Passports expire.
2. **Simultaneous Portal Notifications**: Your internal staff and officials simultaneously receive in-app system notifications, audio chimes, and dashboard alerts.
3. **Official Mobile Coexistence**: **You do NOT lose your phone WhatsApp!** Your staff can continue using the official WhatsApp Business app on your company smartphone for daily client conversations and calls, while MyTask CRM concurrently sends automated notices through the Cloud API.

---

## 2. Prerequisites & Verification Checklist

Before connecting your WhatsApp account to the MyTask CRM Settings module, verify each of the following 5 requirements:

```
[ ] Step 1: Smartphone running official WhatsApp Business App (v2.24.17 or newer)
[ ] Step 2: Meta Business Portfolio & Legal Verification (business.facebook.com)
[ ] Step 3: WhatsApp Business Account (WABA) with Payment Method attached
[ ] Step 4: Approved Message Template (Category: UTILITY)
[ ] Step 5: Permanent System User Access Token generated (Never expires)
```

---

## 3. Step-by-Step Preparation Guide

### Step 1: Mobile Phone Readiness (WhatsApp Business App)

> **Important:** The number must be registered on the WhatsApp Business App (not standard consumer WhatsApp).

* **Check App Version**: Open the WhatsApp Business app on your phone > **Settings > Help > App Info**. Verify the version is **2.24.17 or later**.
* **If currently on Personal WhatsApp**: Download *WhatsApp Business* from the Google Play Store or Apple App Store. When prompted, select **Transfer from WhatsApp**. All existing chats and media are preserved.
* **OTP Verification**: Keep the physical phone powered on and connected to cellular network, as Meta will send an SMS or Voice OTP during initial registration.

---

### Step 2: Meta Business Portfolio & Legal Verification

1. Navigate to the **Meta Business Settings**: [https://business.facebook.com/settings](https://business.facebook.com/settings).
2. Go to **Business Info** (bottom of the left navigation menu).
3. Under **Business Verification Status**, click **Start Verification** (or verify it says *Verified*).
   * Submit your official UAE Trade License / Certificate of Incorporation.
   * Submit an official utility bill or bank statement showing your corporate address and phone number.
4. **Display Name**: Choose a display name that strictly matches your Trade License or commercial brand (e.g., *"Invest First Business Services"*). Meta approves standard business names within 1 to 4 hours.

---

### Step 3: Meta Developer App & WhatsApp Cloud API Setup

1. Open **Meta for Developers**: [https://developers.facebook.com](https://developers.facebook.com).
2. Click **My Apps > Create App**.
3. Select **Other > Business** as the app type and enter your application display name.
4. In the App Dashboard, locate **WhatsApp** and click **Set Up**.
5. Select your verified Meta Business Portfolio.
6. In the left sidebar, click **WhatsApp > API Setup**.
7. Under **Step 1: Select phone numbers**, locate:
   * **Phone Number ID**: (A 15-digit numeric ID, e.g., `109827364512345`).
   * **WhatsApp Business Account (WABA) ID**: (A 15-digit numeric ID, e.g., `198273645012345`).

---

### Step 4: Generate Permanent System User Access Token

> **Caution:** Do NOT use the temporary 24-hour test token shown on the API Setup screen. It will expire after 24 hours and halt notifications. Follow these steps to generate a permanent token:

1. In **Meta Business Settings** ([https://business.facebook.com/settings](https://business.facebook.com/settings)), click **Users > System Users** in the left menu.
2. Click **Add**, name the user (e.g., `MyTask CRM Automation`), and set the role to **Admin System User**.
3. Click **Add Assets**, select **Apps**, choose your WhatsApp Developer App, and toggle **Full Control (Manage App)**.
4. Click **Generate New Token**:
   * Select your WhatsApp App.
   * Set **Token Expiration** to **Never**.
   * Under permissions, check:
     * `whatsapp_business_messaging`
     * `whatsapp_business_management`
5. Click **Generate Token** and copy the resulting string (starts with `EAAG...`).
   * *Note: This token is displayed only once. Store it securely.*

---

### Step 5: Submit Official Pre-Approved Expiry Template

In Meta WhatsApp Manager, automated notifications must be pre-approved under the **UTILITY** category:

1. In Meta Developer Portal, go to **WhatsApp > Message Templates** (or [https://business.facebook.com/wa/manage/message-templates/](https://business.facebook.com/wa/manage/message-templates/)).
2. Click **Create Template**:
   * **Category**: `UTILITY`
   * **Name**: `document_expiry_alert_v1`
   * **Language**: `English (en)` (and optionally `Arabic (ar)`)
3. **Body Text**: Copy and paste the standard compliance template below:

```text
Hello {{1}},

This is an official expiry notice from {{2}}.
Your document ({{3}}, Ref: {{4}}) is scheduled to expire on {{5}} (in {{6}} days).

Please prepare your renewal documents or contact your account representative {{7}} to initiate the renewal process.

Thank you,
{{2}}
```

4. **Sample Values for Meta Reviewers**:
   * `{{1}}`: Mohammed Al Hashimi
   * `{{2}}`: Invest First Business Services
   * `{{3}}`: Trade License
   * `{{4}}`: TL-2026-98124
   * `{{5}}`: Dec 15, 2026
   * `{{6}}`: 7
   * `{{7}}`: +971 50 123 4567
5. Click **Submit for Review**. *(Utility templates are typically approved automatically within 5 to 30 minutes).*

---

## 4. Client Credentials Extraction Form

Fill in the extracted values below to input into the **MyTask CRM > Settings > Notification & Alert Settings** module:

| Field Name | Description | Extracted Value |
| :--- | :--- | :--- |
| **Phone Number ID** | 15-digit ID from Meta API Setup | `____________________` |
| **WABA ID** | 15-digit WhatsApp Business Account ID | `____________________` |
| **Display Phone Number** | Official office number with country code | `+971 ________________` |
| **System User Token** | Permanent token starting with `EAAG...` | `EAAG________________` |
| **Primary Admin Recipient** | Super Admin mobile number for urgent escalation | `+971 ________________` |
| **Secondary Team Numbers** | Additional staff numbers (PRO, operations) | `+971 ________________` |

---

## 5. Security & Encryption Standards

* **AES-256-GCM Encryption**: Your Permanent System User Token is encrypted at rest in the MyTask CRM database using military-grade AES-256-GCM authenticated cipher.
* **Zero Exposure**: Access tokens are never returned over API calls to client browsers and are never logged in plain text.
* **Official Compliance**: By using Meta's official Cloud API, your organization incurs zero risk of phone number blocking or blacklisting.

---

## 6. Verification & Sign-Off

| Milestone | Verified By (Name & Title) | Date | Status |
| :--- | :--- | :--- | :--- |
| **Phone Coexistence Verified** | | | [ ] PASS |
| **Meta Business Verified** | | | [ ] PASS |
| **System User Token Generated** | | | [ ] PASS |
| **Utility Template Approved** | | | [ ] PASS |
| **Live Test Ping Received** | | | [ ] PASS |
