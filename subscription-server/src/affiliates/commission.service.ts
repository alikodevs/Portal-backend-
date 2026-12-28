import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { StripeConnectService } from './stripe-connect.service';

export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

@Injectable()
export class CommissionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stripeConnect: StripeConnectService,
    private readonly mail: MailService,
  ) {}

  async recordForPaidInvoice(firmId: string, firmName: string, invoiceId: string, grossAmount: number) {
    const attribution = await this.prisma.referralAttribution.findUnique({
      where: { firmId },
      include: { affiliate: { include: { adminUser: true } } },
    });
    if (!attribution || attribution.affiliate.status !== 'ACTIVE' || grossAmount <= 0) {
      return null;
    }

    const partner = attribution.affiliate;
    const rate = Number(partner.commissionRate);
    const commissionAmount = roundMoney((grossAmount * rate) / 100);

    let stripeTransferId: string | null = null;
    let status: 'PENDING' | 'PAID' = 'PENDING';
    let paidAt: Date | null = null;

    if (
      partner.payoutMode === 'INSTANT_SPLIT' &&
      partner.stripeOnboardingComplete &&
      partner.stripeAccountId &&
      commissionAmount > 0
    ) {
      const transfer = await this.stripeConnect.createTransfer({
        amountCents: Math.round(commissionAmount * 100),
        destinationAccountId: partner.stripeAccountId,
        transferGroup: invoiceId,
        metadata: { firmId, affiliateId: partner.id, invoiceId },
      });
      stripeTransferId = transfer.transferId;
      status = 'PAID';
      paidAt = new Date();
    }

    const commission = await this.prisma.affiliateCommission.create({
      data: {
        affiliateId: partner.id,
        firmId,
        platformInvoiceId: invoiceId,
        grossAmount,
        commissionRate: rate,
        commissionAmount,
        status,
        stripeTransferId,
        paidAt,
      },
    });

    await this.mail.sendEmail(
      partner.adminUser.email,
      'Commission Earned - SerawitLaw',
      `<p>You earned a $${commissionAmount} commission (${status}) from ${firmName}.</p>`,
    );

    return commission;
  }

  async reverseInvoiceCommissions(stripeInvoiceId: string) {
    const commissions = await this.prisma.affiliateCommission.findMany({
      where: { platformInvoice: { stripeInvoiceId }, status: { not: 'REVERSED' } },
    });
    for (const c of commissions) {
      if (c.stripeTransferId) {
        await this.stripeConnect.reverseTransfer(c.stripeTransferId);
      }
      await this.prisma.affiliateCommission.update({
        where: { id: c.id },
        data: { status: 'REVERSED' },
      });
    }
  }
}
