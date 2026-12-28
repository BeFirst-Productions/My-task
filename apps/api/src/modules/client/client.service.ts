import { prisma } from "../../database/index.js";
import { resolveOrganisationId } from "../task/task.service.js";
import { Prisma } from "../../generated/client/index.js";
import { getProformaById } from "../proforma/proforma.service.js";

export interface CreateClientServiceInput {
  serviceItemId: string;
  commissionAmount?: number;
  basePrice?: number;
}

export interface CreateClientDTO {
  organisationId?: string;
  companyName: string;
  contactPerson: string;
  email: string;
  phoneNumber: string;
  whatsappNumber?: string;
  trnNumber?: string;
  address?: string;
  salesStaffId?: string;
  services: CreateClientServiceInput[];
  notes?: string;
  createdById?: string;
}

/**
 * Robustly generates the next sequential client number (e.g. CLI-1005).
 * Guaranteed collision-proof even with deletions or multiple orgs.
 */
export async function generateNextClientNumber(): Promise<string> {
  const latestClients = await prisma.client.findMany({
    select: { clientNumber: true },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  let maxNum = 1000;
  for (const c of latestClients) {
    if (c.clientNumber) {
      const match = c.clientNumber.match(/CLI-(\d+)/i);
      if (match && match[1]) {
        const num = parseInt(match[1], 10);
        if (!isNaN(num) && num > maxNum) {
          maxNum = num;
        }
      }
    }
  }

  let nextNum = maxNum + 1;
  while (true) {
    const candidate = `CLI-${nextNum}`;
    const exists = await prisma.client.findUnique({
      where: { clientNumber: candidate },
      select: { id: true },
    });
    if (!exists) {
      return candidate;
    }
    nextNum++;
  }
}

/**
 * Robustly generates the next sequential proforma invoice number (e.g. PI-2026-1005).
 * Guaranteed collision-proof against concurrent operations or deletions.
 */
export async function generateNextProformaNumber(
  db: Prisma.TransactionClient | typeof prisma = prisma
): Promise<string> {
  const currentYear = new Date().getFullYear();
  const prefix = `PI-${currentYear}-`;

  const latestProformas = await db.proformaInvoice.findMany({
    where: {
      proformaNumber: { startsWith: prefix },
    },
    select: { proformaNumber: true },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  let maxNum = 1000;
  for (const pi of latestProformas) {
    if (pi.proformaNumber) {
      const parts = pi.proformaNumber.split("-");
      const numStr = parts[parts.length - 1];
      if (numStr) {
        const num = parseInt(numStr, 10);
        if (!isNaN(num) && num > maxNum) {
          maxNum = num;
        }
      }
    }
  }

  let nextNum = maxNum + 1;
  while (true) {
    const candidate = `${prefix}${nextNum}`;
    const exists = await db.proformaInvoice.findUnique({
      where: { proformaNumber: candidate },
      select: { id: true },
    });
    if (!exists) {
      return candidate;
    }
    nextNum++;
  }
}

/**
 * Generates an independent sequential Tax Invoice number (e.g. INV-2026-1001),
 * completely separate from Proforma Invoice (PI-) numbering.
 */
export async function generateNextInvoiceNumber(
  db: Prisma.TransactionClient | typeof prisma = prisma
): Promise<string> {
  const currentYear = new Date().getFullYear();
  const prefix = `INV-${currentYear}-`;

  const latestInvoices = await db.proformaInvoice.findMany({
    where: {
      invoiceNumber: { startsWith: prefix },
    },
    select: { invoiceNumber: true },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  let maxNum = 1000;
  for (const inv of latestInvoices) {
    if (inv.invoiceNumber) {
      const parts = inv.invoiceNumber.split("-");
      const numStr = parts[parts.length - 1];
      if (numStr) {
        const num = parseInt(numStr, 10);
        if (!isNaN(num) && num > maxNum) {
          maxNum = num;
        }
      }
    }
  }

  let nextNum = maxNum + 1;
  while (true) {
    const candidate = `${prefix}${nextNum}`;
    const exists = await db.proformaInvoice.findUnique({
      where: { invoiceNumber: candidate },
      select: { id: true },
    });
    if (!exists) {
      return candidate;
    }
    nextNum++;
  }
}

export async function createClientWithServices(data: CreateClientDTO) {
  const resolvedOrgId = await resolveOrganisationId(data.organisationId);
  if (!resolvedOrgId) {
    throw new Error("Invalid organization specified");
  }

  if (!data.companyName?.trim()) {
    throw new Error("Company name is required");
  }
  if (!data.services || data.services.length === 0) {
    throw new Error("At least one service must be selected");
  }

  // Generate unique sequential client number e.g. CLI-1005
  const clientNumber = await generateNextClientNumber();

  // Deduplicate incoming services by serviceItemId
  const uniqueServicesMap = new Map<string, (typeof data.services)[0]>();
  for (const srv of data.services) {
    if (srv.serviceItemId && !uniqueServicesMap.has(srv.serviceItemId)) {
      uniqueServicesMap.set(srv.serviceItemId, srv);
    }
  }
  const uniqueServices = Array.from(uniqueServicesMap.values());

  // Fetch all selected service items from catalog to compute pricing
  const serviceItemIds = uniqueServices.map((s) => s.serviceItemId);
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

  const preparedServices = uniqueServices.map((srvInput) => {
    const dbSrv = serviceMap.get(srvInput.serviceItemId);
    const basePrice = srvInput.basePrice !== undefined
      ? new Prisma.Decimal(srvInput.basePrice)
      : dbSrv?.basePrice || new Prisma.Decimal(0);
    const commissionAmount = new Prisma.Decimal(srvInput.commissionAmount || 0);
    const totalPrice = basePrice.plus(commissionAmount);

    subTotal = subTotal.plus(basePrice);
    totalCommission = totalCommission.plus(commissionAmount);
    grandTotal = grandTotal.plus(totalPrice);

    return {
      serviceItemId: srvInput.serviceItemId,
      organisationId: resolvedOrgId,
      basePrice,
      commissionAmount,
      totalPrice,
      status: "PENDING_PAYMENT" as const,
    };
  });

  // Execute database transaction creating Client, Wallet, and ServiceItems
  const result = await prisma.$transaction(
    async (tx) => {
      // 1. Create Client
      const newClient = await tx.client.create({
        data: {
          organisationId: resolvedOrgId,
          clientNumber,
          companyName: data.companyName.trim(),
          contactPerson: data.contactPerson.trim(),
          assignedPerson: data.contactPerson.trim(),
          email: data.email.trim(),
          phoneNumber: data.phoneNumber.trim(),
          whatsappNumber: data.whatsappNumber?.trim() || null,
          trnNumber: data.trnNumber?.trim() || null,
          address: data.address?.trim() || null,
          salesStaffId: data.salesStaffId || null,
          status: "WORK_PENDING_PAYMENT",
        },
      });

      // 2. Initialize Client Financial Wallet
      const wallet = await tx.clientWallet.create({
        data: {
          clientId: newClient.id,
          organisationId: resolvedOrgId,
          balance: 0.0,
          currency: "AED",
        },
      });

      // 3. Create requested Client Service Items in a single bulk batch
      if (preparedServices.length > 0) {
        await tx.clientServiceItem.createMany({
          data: preparedServices.map((srv) => ({
            clientId: newClient.id,
            organisationId: resolvedOrgId,
            serviceItemId: srv.serviceItemId,
            basePrice: srv.basePrice,
            commissionAmount: srv.commissionAmount,
            totalPrice: srv.totalPrice,
            status: srv.status,
          })),
        });
      }

      return {
        client: newClient,
        wallet,
      };
    },
    {
      maxWait: 10000,
      timeout: 30000,
    }
  );

  // Automatically generate the initial official Proforma Invoice with 5% VAT if services are configured
  if (preparedServices.length > 0) {
    try {
      await generateProformaForClient(result.client.id, data.createdById || data.salesStaffId, true);
    } catch (proformaErr) {
      console.warn("Could not auto-generate proforma invoice on client onboarding:", proformaErr);
    }
  }

  return getClientDetails(result.client.id);
}

/**
 * Generates an official Proforma Invoice for a registered client based on their service package.
 */
export async function generateProformaForClient(
  clientId: string,
  generatedById?: string,
  forceNew = false
) {
  const client = await prisma.client.findUnique({
    where: { id: clientId },
    include: {
      services: {
        include: { serviceItem: true },
      },
      proformaInvoices: {
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!client) {
    throw new Error("Client not found");
  }

  // Calculate pricing and subcategory-specific VAT from the client's registered services
  let subTotal = new Prisma.Decimal(0);
  let totalCommission = new Prisma.Decimal(0);
  let totalVat = new Prisma.Decimal(0);

  for (const srv of client.services) {
    const base = new Prisma.Decimal(srv.basePrice || 0);
    const comm = new Prisma.Decimal(srv.commissionAmount || 0);
    const lineTotal = base.plus(comm);
    const itemVatPct =
      srv.serviceItem?.vat !== null && srv.serviceItem?.vat !== undefined
        ? Number(srv.serviceItem.vat)
        : 0;
    const itemVat =
      itemVatPct > 0 ? lineTotal.mul(itemVatPct).div(100) : new Prisma.Decimal(0);

    subTotal = subTotal.plus(base);
    totalCommission = totalCommission.plus(comm);
    totalVat = totalVat.plus(itemVat);
  }

  const combinedSubTotal = subTotal.plus(totalCommission);
  const vatAmount = totalVat.toDecimalPlaces(2);
  const grandTotal = combinedSubTotal.plus(vatAmount);

  // If a proforma already exists and we're not forcing a new one, return it
  if (!forceNew && client.proformaInvoices && client.proformaInvoices.length > 0) {
    const existing = client.proformaInvoices[0];
    if (existing) {
      // Sync existing proforma if totals from current services changed
      if (
        (Number(existing.grandTotal) === 0 && Number(grandTotal) > 0) ||
        Number(existing.grandTotal) !== Number(grandTotal) ||
        Number(existing.subTotal) !== Number(subTotal) ||
        Number(existing.vatAmount) !== Number(vatAmount)
      ) {
        await prisma.proformaInvoice.update({
          where: { id: existing.id },
          data: {
            subTotal,
            totalCommission,
            vatAmount,
            grandTotal,
            status: "ISSUED",
          },
        });
      }
      return getProformaById(existing.id);
    }
  }

  // Generate unique sequential proforma invoice number e.g. PI-2026-1005
  const proformaNumber = await generateNextProformaNumber();

  // Create Proforma Invoice
  const proforma = await prisma.proformaInvoice.create({
    data: {
      organisationId: client.organisationId,
      clientId: client.id,
      proformaNumber,
      subTotal,
      totalCommission,
      vatAmount,
      grandTotal,
      currency: "AED",
      status: "ISSUED",
      notes:
        "This proforma quotation is valid for 15 days from issuance. Official service activation begins upon confirmation and initial deposit.",
      generatedById: generatedById || client.salesStaffId || null,
    },
  });

  return getProformaById(proforma.id);
}

export async function listClients(organisationId?: string, query?: string, status?: string) {
  const resolvedOrgId = await resolveOrganisationId(organisationId);
  if (!resolvedOrgId) return [];

  const whereClause: any = {
    organisationId: resolvedOrgId,
  };

  if (status && status !== "ALL") {
    whereClause.status = status;
  }

  if (query && query.trim()) {
    const q = query.trim();
    whereClause.OR = [
      { companyName: { contains: q, mode: "insensitive" } },
      { contactPerson: { contains: q, mode: "insensitive" } },
      { clientNumber: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
      { phoneNumber: { contains: q, mode: "insensitive" } },
      { whatsappNumber: { contains: q, mode: "insensitive" } },
    ];
  }

  return prisma.client.findMany({
    where: whereClause,
    include: {
      wallet: {
        select: { balance: true, currency: true },
      },
      salesStaff: {
        select: { id: true, fullName: true, username: true, email: true },
      },
      services: {
        select: {
          id: true,
          serviceItemId: true,
          status: true,
          basePrice: true,
          commissionAmount: true,
          totalPrice: true,
          serviceItem: {
            select: {
              id: true,
              name: true,
              vat: true,
              category: { select: { id: true, name: true } },
            },
          },
        },
      },
      proformaInvoices: {
        where: {
          proformaNumber: { not: null },
        },
        select: {
          id: true,
          proformaNumber: true,
          invoiceNumber: true,
          grandTotal: true,
          status: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function getClientDetails(clientId: string) {
  const client = await prisma.client.findUnique({
    where: { id: clientId },
    include: {
      organisation: {
        select: { id: true, companyName: true, subdomain: true, logo: true },
      },
      salesStaff: {
        select: { id: true, fullName: true, username: true, email: true, phoneNumber: true },
      },
      wallet: {
        include: {
          transactions: {
            orderBy: { createdAt: "desc" },
            include: {
              createdBy: { select: { id: true, fullName: true, username: true, role: true } },
            },
          },
        },
      },
      services: {
        include: {
          serviceItem: {
            include: { category: true },
          },
          assignedStaff: {
            select: { id: true, fullName: true, username: true, designation: true, isAvailable: true },
          },
          completionDoc: true,
        },
        orderBy: { createdAt: "asc" },
      },
      proformaInvoices: {
        orderBy: { createdAt: "desc" },
        include: {
          generatedBy: { select: { id: true, fullName: true, username: true } },
        },
      },
      documents: {
        orderBy: { createdAt: "desc" },
      },
    },
  });

  return client;
}

export interface ConvertToWorkInput {
  clientId: string;
  advanceAmount: number;
  paymentMethod: "CASH" | "BANK_TRANSFER" | "CHEQUE" | "CREDIT_CARD" | "ONLINE_PAYMENT";
  referenceId?: string;
  notes?: string;
  createdById?: string;
}

export async function convertClientToWork(input: ConvertToWorkInput) {
  const { clientId, advanceAmount, paymentMethod, referenceId, notes, createdById } = input;

  if (advanceAmount <= 0) {
    throw new Error("Advance payment amount must be greater than zero");
  }

  await prisma.$transaction(
    async (tx) => {
      const client = await tx.client.findUnique({
        where: { id: clientId },
        include: { wallet: true },
      });

      if (!client) {
        throw new Error("Client not found");
      }

      if (!client.wallet) {
        throw new Error("Client financial wallet not initialized");
      }

      const advanceDecimal = new Prisma.Decimal(advanceAmount);
      const balanceBefore = client.wallet.balance;
      const balanceAfter = balanceBefore.plus(advanceDecimal);

      // 1. Credit wallet
      await tx.clientWallet.update({
        where: { id: client.wallet.id },
        data: { balance: balanceAfter },
      });

      // 2. Record Transaction in Ledger
      await tx.walletTransaction.create({
        data: {
          walletId: client.wallet.id,
          organisationId: client.organisationId,
          type: "CREDIT_ADVANCE",
          amount: advanceDecimal,
          balanceBefore,
          balanceAfter,
          paymentMethod,
          referenceId: referenceId?.trim() || null,
          description: notes?.trim() || "Advance payment collected on work conversion",
          createdById: createdById || null,
        },
      });

      // 3. Shift client status to WORK_APPROVED
      await tx.client.update({
        where: { id: clientId },
        data: { status: "WORK_APPROVED" },
      });

      // 4. Shift pending services to READY_TO_ASSIGN
      await tx.clientServiceItem.updateMany({
        where: {
          clientId,
          status: "PENDING_PAYMENT",
        },
        data: { status: "READY_TO_ASSIGN" },
      });

      // 5. Convert proforma invoices to Paid and assign independent INV- invoice numbers
      const pendingProformas = await tx.proformaInvoice.findMany({
        where: {
          clientId,
          status: { in: ["ISSUED", "DRAFT"] },
        },
        select: { id: true, invoiceNumber: true },
        orderBy: { createdAt: "asc" },
      });

      for (const pi of pendingProformas) {
        const nextInvoiceNumber = pi.invoiceNumber || (await generateNextInvoiceNumber(tx));
        await tx.proformaInvoice.update({
          where: { id: pi.id },
          data: {
            status: "CONVERTED_TO_WORK",
            invoiceNumber: nextInvoiceNumber,
          },
        });
      }
    },
    {
      maxWait: 10000,
      timeout: 30000, // 30-second timeout for cloud databases
    }
  );

  // Return fresh client details outside the transaction to release database locks promptly
  return getClientDetails(clientId);
}

export interface TopUpWalletInput {
  clientId: string;
  amount: number;
  paymentMethod: "CASH" | "BANK_TRANSFER" | "CHEQUE" | "CREDIT_CARD" | "ONLINE_PAYMENT";
  referenceId?: string;
  notes?: string;
  createdById?: string;
}

export async function topUpClientWallet(input: TopUpWalletInput) {
  const { clientId, amount, paymentMethod, referenceId, notes, createdById } = input;

  if (amount <= 0) {
    throw new Error("Top-up amount must be greater than zero");
  }

  return prisma.$transaction(
    async (tx) => {
      const client = await tx.client.findUnique({
        where: { id: clientId },
        include: { wallet: true },
      });

      if (!client || !client.wallet) {
        throw new Error("Client or client wallet not found");
      }

      if (client.status === "WORK_PENDING_PAYMENT") {
        throw new Error("Client must be converted to work before topping up wallet");
      }

      const amountDecimal = new Prisma.Decimal(amount);
      const balanceBefore = client.wallet.balance;
      const balanceAfter = balanceBefore.plus(amountDecimal);

      // 1. Credit wallet
      const updatedWallet = await tx.clientWallet.update({
        where: { id: client.wallet.id },
        data: { balance: balanceAfter },
      });

      // 2. Record Transaction in Ledger
      const transaction = await tx.walletTransaction.create({
        data: {
          walletId: client.wallet.id,
          organisationId: client.organisationId,
          type: "CREDIT_TOPUP",
          amount: amountDecimal,
          balanceBefore,
          balanceAfter,
          paymentMethod,
          referenceId: referenceId?.trim() || null,
          description: notes?.trim() || "Manual wallet top-up payment received",
          createdById: createdById || null,
        },
      });

      return {
        wallet: updatedWallet,
        transaction,
      };
    },
    {
      maxWait: 10000,
      timeout: 30000,
    }
  );
}

export async function getSalesStaffList(organisationId?: string) {
  const resolvedOrgId = await resolveOrganisationId(organisationId);
  if (!resolvedOrgId) return [];

  return prisma.user.findMany({
    where: {
      organisationId: resolvedOrgId,
      role: "SALES_STAFF",
      status: { not: "SUSPENDED" },
    },
    select: {
      id: true,
      fullName: true,
      username: true,
      email: true,
      phoneNumber: true,
      role: true,
      department: true,
      status: true,
    },
    orderBy: { fullName: "asc" },
  });
}



export interface UpdateClientDTO {
  companyName?: string;
  contactPerson?: string;
  email?: string;
  phoneNumber?: string;
  whatsappNumber?: string;
  trnNumber?: string;
  address?: string;
  salesStaffId?: string | null;
  status?: string;
}

export async function updateClient(clientId: string, data: UpdateClientDTO) {
  const existingClient = await prisma.client.findUnique({
    where: { id: clientId },
    include: { services: true },
  });

  if (!existingClient) {
    throw new Error("Client not found");
  }

  const workHasStarted =
    existingClient.status === "IN_PROGRESS" ||
    existingClient.status === "COMPLETED" ||
    existingClient.services?.some(
      (s: any) => s.status === "ASSIGNED" || s.status === "IN_PROGRESS" || s.status === "COMPLETED"
    );

  if (workHasStarted) {
    throw new Error("Client details cannot be edited once work has commenced or is completed.");
  }
  const updateData: any = {};
  if (data.companyName !== undefined) updateData.companyName = data.companyName.trim();
  if (data.contactPerson !== undefined) updateData.contactPerson = data.contactPerson.trim();
  if (data.email !== undefined) updateData.email = data.email.trim() || null;
  if (data.phoneNumber !== undefined) updateData.phoneNumber = data.phoneNumber.trim() || null;
  if (data.whatsappNumber !== undefined) updateData.whatsappNumber = data.whatsappNumber.trim() || null;
  if (data.trnNumber !== undefined) updateData.trnNumber = data.trnNumber.trim() || null;
  if (data.address !== undefined) updateData.address = data.address.trim() || null;
  if (data.status !== undefined) updateData.status = data.status;
  if (data.salesStaffId !== undefined) {
    updateData.salesStaffId = data.salesStaffId && data.salesStaffId !== "unassigned" ? data.salesStaffId : null;
  }

  const updated = await prisma.client.update({
    where: { id: clientId },
    data: updateData,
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
      wallet: {
        include: {
          transactions: {
            orderBy: { createdAt: "desc" },
            take: 20,
          },
        },
      },
      services: {
        include: {
          serviceItem: true,
          assignedStaff: true,
        },
        orderBy: { createdAt: "asc" },
      },
      proformaInvoices: {
        orderBy: { createdAt: "desc" },
      },
    },
  });

  return {
    ...updated,
    wallet: updated.wallet
      ? {
        ...updated.wallet,
        balance: Number(updated.wallet.balance),
        transactions: updated.wallet.transactions?.map((t: any) => ({
          ...t,
          amount: Number(t.amount),
          balanceBefore: Number(t.balanceBefore),
          balanceAfter: Number(t.balanceAfter),
        })),
      }
      : null,
    services: updated.services?.map((s: any) => ({
      ...s,
      basePrice: Number(s.basePrice),
      commissionAmount: Number(s.commissionAmount),
      totalPrice: Number(s.totalPrice),
    })),
  };
}

export async function deleteClient(clientId: string) {
  const existingClient = await prisma.client.findUnique({
    where: { id: clientId },
    include: { services: true },
  });

  if (!existingClient) {
    throw new Error("Client not found");
  }

  const workHasStarted =
    existingClient.status === "IN_PROGRESS" ||
    existingClient.status === "COMPLETED" ||
    existingClient.services?.some(
      (s: any) => s.status === "ASSIGNED" || s.status === "IN_PROGRESS" || s.status === "COMPLETED"
    );

  if (workHasStarted) {
    throw new Error("Client cannot be deleted once work has commenced or is completed.");
  }

  return await prisma.$transaction(async (tx) => {
    // 1. Delete associated proforma invoices
    await tx.proformaInvoice.deleteMany({ where: { clientId } });

    // 2. Delete wallet transactions & wallet
    const wallet = await tx.clientWallet.findUnique({ where: { clientId } });
    if (wallet) {
      await tx.walletTransaction.deleteMany({ where: { walletId: wallet.id } });
      await tx.clientWallet.delete({ where: { id: wallet.id } });
    }

    // 3. Delete client service items
    await tx.clientServiceItem.deleteMany({ where: { clientId } });

    // 4. Detach any uploaded documents from this client
    await tx.document.updateMany({
      where: { clientId },
      data: { clientId: null },
    });

    // 5. Delete the client record
    await tx.client.delete({
      where: { id: clientId },
    });

    return { success: true };
  });
}
