import { prisma } from "../../database/index.js";
import { resolveOrganisationId } from "../task/task.service.js";
import { Prisma } from "../../generated/client/index.js";
import {
  generateNextClientNumber,
  generateNextProformaNumber,
  generateNextInvoiceNumber,
} from "../client/client.service.js";

export interface CreateProformaInput {
  organisationId?: string;
  documentType?: "PROFORMA" | "INVOICE";
  clientId?: string;
  clientData?: {
    companyName: string;
    contactPerson: string;
    email?: string;
    phoneNumber?: string;
    whatsappNumber?: string;
    trnNumber?: string;
    address?: string;
    salesStaffId?: string;
  };
  services: {
    serviceItemId: string;
    basePrice?: number;
    commissionAmount?: number;
    quantity?: number;
  }[];
  currency?: string;
  vatRate?: number;
  status?: "DRAFT" | "ISSUED" | "CONVERTED_TO_WORK";
  notes?: string;
  generatedById?: string;
}

export async function listProformas(organisationId?: string) {
  const resolvedOrgId = await resolveOrganisationId(organisationId);
  if (!resolvedOrgId) return [];

  return prisma.proformaInvoice.findMany({
    where: { organisationId: resolvedOrgId },
    include: {
      organisation: {
        select: {
          id: true,
          companyName: true,
          subdomain: true,
          primaryLocation: true,
          setting: true,
        },
      },
      client: {
        select: {
          id: true,
          clientNumber: true,
          companyName: true,
          contactPerson: true,
          email: true,
          phoneNumber: true,
          whatsappNumber: true,
        },
      },
      generatedBy: {
        select: {
          id: true,
          fullName: true,
          username: true,
          email: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function getProformaById(id: string) {
  const proforma = await prisma.proformaInvoice.findUnique({
    where: { id },
    include: {
      organisation: {
        include: { setting: true },
      },
      client: {
        include: {
          salesStaff: {
            select: {
              id: true,
              fullName: true,
              username: true,
              email: true,
              phoneNumber: true,
            },
          },
          services: {
            include: {
              serviceItem: {
                include: { category: true },
              },
            },
            orderBy: { createdAt: "asc" },
          },
        },
      },
      generatedBy: {
        select: {
          id: true,
          fullName: true,
          username: true,
          email: true,
          phoneNumber: true,
        },
      },
    },
  });

  return proforma;
}

export async function createProforma(data: CreateProformaInput) {
  const resolvedOrgId = await resolveOrganisationId(data.organisationId);
  if (!resolvedOrgId) {
    throw new Error("Invalid organization specified");
  }

  let clientId = data.clientId;
  let targetSalesStaffId: string | null = null;

  // 1. If creating a new client on the fly
  if (!clientId && data.clientData) {
    if (!data.clientData.companyName?.trim()) {
      throw new Error("Company name is required for new client");
    }
    const clientNumber = await generateNextClientNumber();
    targetSalesStaffId = data.clientData.salesStaffId || null;

    const newClient = await prisma.client.create({
      data: {
        organisationId: resolvedOrgId,
        clientNumber,
        companyName: data.clientData.companyName.trim(),
        contactPerson: (data.clientData.contactPerson || data.clientData.companyName).trim(),
        assignedPerson: (data.clientData.contactPerson || data.clientData.companyName).trim(),
        email: data.clientData.email?.trim() || `${data.clientData.companyName.replace(/\s+/g, ".").toLowerCase()}@client.ae`,
        phoneNumber: data.clientData.phoneNumber?.trim() || "+971500000000",
        whatsappNumber: data.clientData.whatsappNumber?.trim() || null,
        trnNumber: data.clientData.trnNumber?.trim() || null,
        address: data.clientData.address?.trim() || null,
        salesStaffId: targetSalesStaffId,
        status: "WORK_PENDING_PAYMENT",
      },
    });

    clientId = newClient.id;

    // Initialize Financial Wallet
    await prisma.clientWallet.create({
      data: {
        clientId: newClient.id,
        organisationId: resolvedOrgId,
        balance: 0.0,
        currency: data.currency || "AED",
      },
    });
  }

  if (!clientId) {
    throw new Error("Client ID or Client Details must be provided");
  }

  const existingClient = await prisma.client.findUnique({
    where: { id: clientId },
  });
  if (!existingClient) {
    throw new Error("Client not found");
  }
  if (!targetSalesStaffId) {
    targetSalesStaffId = existingClient.salesStaffId;
  }

  // 2. Validate selected services
  if (!data.services || data.services.length === 0) {
    throw new Error("At least one service must be selected for the proforma invoice");
  }

  const serviceItemIds = data.services.map((s) => s.serviceItemId);
  const dbServices = await prisma.serviceItem.findMany({
    where: {
      id: { in: serviceItemIds },
      organisationId: resolvedOrgId,
    },
  });
  const serviceMap = new Map(dbServices.map((s) => [s.id, s]));

  let subTotal = new Prisma.Decimal(0);
  let totalCommission = new Prisma.Decimal(0);
  let grandTotal = new Prisma.Decimal(0);
  let totalVat = new Prisma.Decimal(0);

  // 3. Record service items for the client
  for (const srvInput of data.services) {
    const dbSrv = serviceMap.get(srvInput.serviceItemId);
    const qty = srvInput.quantity && srvInput.quantity > 0 ? srvInput.quantity : 1;
    const unitBase = srvInput.basePrice !== undefined
      ? new Prisma.Decimal(srvInput.basePrice)
      : dbSrv?.basePrice || new Prisma.Decimal(0);
    const unitComm = new Prisma.Decimal(srvInput.commissionAmount || 0);

    const basePrice = unitBase.mul(qty);
    const commissionAmount = unitComm.mul(qty);
    const totalPrice = basePrice.plus(commissionAmount);

    // Apply VAT only when the selected subcategory has a VAT percentage configured
    const itemVatPct =
      dbSrv?.vat !== null && dbSrv?.vat !== undefined ? Number(dbSrv.vat) : 0;
    const itemVat =
      itemVatPct > 0 ? totalPrice.mul(itemVatPct).div(100) : new Prisma.Decimal(0);

    subTotal = subTotal.plus(basePrice);
    totalCommission = totalCommission.plus(commissionAmount);
    grandTotal = grandTotal.plus(totalPrice);
    totalVat = totalVat.plus(itemVat);

    await prisma.clientServiceItem.create({
      data: {
        clientId: existingClient.id,
        serviceItemId: srvInput.serviceItemId,
        organisationId: resolvedOrgId,
        basePrice,
        commissionAmount,
        totalPrice,
        status: "PENDING_PAYMENT",
      },
    });
  }

  // 4. Generate independent sequential Proforma (PI-) and/or Invoice (INV-) numbers
  const isDirectInvoice = data.documentType === "INVOICE";
  const proformaNumber = isDirectInvoice ? null : await generateNextProformaNumber();
  const invoiceNumber =
    isDirectInvoice || data.status === "CONVERTED_TO_WORK"
      ? await generateNextInvoiceNumber()
      : null;

  // 5. Calculate VAT strictly from selected subcategories that have VAT configured
  const combinedSubTotal = subTotal.plus(totalCommission);
  const vatAmount = totalVat.toDecimalPlaces(2);
  const finalGrandTotal = combinedSubTotal.plus(vatAmount);

  // 6. Create Proforma / Tax Invoice record with calculated VAT
  const proforma = await prisma.proformaInvoice.create({
    data: {
      organisationId: resolvedOrgId,
      clientId: existingClient.id,
      proformaNumber,
      invoiceNumber,
      subTotal,
      totalCommission,
      vatAmount,
      grandTotal: finalGrandTotal,
      currency: data.currency || "AED",
      status: (data.status as any) || "ISSUED",
      notes:
        data.notes ||
        "This proforma quotation is valid for 15 days from issuance. Official service activation begins upon confirmation and initial deposit.",
      generatedById: data.generatedById || targetSalesStaffId || null,
    },
  });

  return getProformaById(proforma.id);
}

export async function deleteProforma(id: string) {
  const existing = await prisma.proformaInvoice.findUnique({
    where: { id },
  });

  if (!existing) {
    throw new Error("Proforma invoice not found");
  }

  await prisma.proformaInvoice.delete({
    where: { id },
  });

  return { message: "Proforma invoice deleted successfully" };
}
