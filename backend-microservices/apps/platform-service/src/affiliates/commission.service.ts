import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';

export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

@Injectable()
export class CommissionService {
  constructor(
    private readonly prisma: PrismaService,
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

    const commission = await this.prisma.affiliateCommission.create({
      data: {
        affiliateId: partner.id,
        firmId,
        platformInvoiceId: invoiceId,
        grossAmount,
        commissionRate: rate,
        commissionAmount,
        status:'PENDING',
      },
    });

    await this.mail.sendEmail(
      partner.adminUser.email,
      'Commission Earned - SerawitLaw',
      `<p>You earned a $${commissionAmount} commission (${commission.status}) from ${firmName}.</p>`,
    );

    return commission;
  }

  async reverseInvoiceCommissions(stripeInvoiceId: string) {
    const commissions = await this.prisma.affiliateCommission.findMany({
      where: { platformInvoice: { stripeInvoiceId }, status: { in: ['PENDING','APPROVED'] } },
    });
    for (const c of commissions) {
      await this.prisma.affiliateCommission.updateMany({
        where: { id: c.id, status: c.status },
        data: { status: 'REVERSED' },
      });
    }
  }
}
