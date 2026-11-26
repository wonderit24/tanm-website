import { Module } from '@nestjs/common';
import { PAYMENT_PROVIDER } from '../payments/payment-provider.js';
import { PaystackProvider } from '../payments/paystack.provider.js';
import { GivingController } from './giving.controller.js';
import { GivingService } from './giving.service.js';

@Module({
  controllers: [GivingController],
  providers: [GivingService, PaystackProvider, { provide: PAYMENT_PROVIDER, useExisting: PaystackProvider }],
  exports: [GivingService],
})
export class GivingModule {}
