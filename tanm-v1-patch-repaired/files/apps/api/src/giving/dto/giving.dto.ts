import { Type } from 'class-transformer';
import {
  IsDateString, IsEmail, IsIn, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min,
} from 'class-validator';
import { GIVING_PURPOSES, MANUAL_GIVING_METHODS, MAX_GIFT, MIN_GIFT } from '../../common/constants.js';
import { PaginationQuery } from '../../common/pagination.js';

export class CreateIntentDto {
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(MIN_GIFT) @Max(MAX_GIFT)
  amount!: number;

  @IsIn(GIVING_PURPOSES) purpose!: string;
  @IsOptional() @IsString() @MaxLength(40) purposeRefId?: string;
  @IsOptional() @IsString() @MaxLength(120) donorName?: string;
  @IsOptional() @IsEmail() @MaxLength(254) donorEmail?: string;
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class ManualGivingDto {
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(MIN_GIFT) @Max(MAX_GIFT)
  amount!: number;

  @IsDateString() givenOn!: string;
  @IsIn(GIVING_PURPOSES) purpose!: string;
  @IsOptional() @IsString() @MaxLength(40) purposeRefId?: string;
  @IsIn(MANUAL_GIVING_METHODS) method!: string;
  @IsOptional() @IsString() @MaxLength(120) reference?: string;
  @IsOptional() @IsString() @MaxLength(40) proofAssetId?: string;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

export class ReviewGivingDto {
  @IsIn(['VERIFY', 'REJECT', 'REQUEST_CORRECTION']) action!: 'VERIFY' | 'REJECT' | 'REQUEST_CORRECTION';
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

export class CorrectGivingDto {
  @IsString() @MaxLength(1000) reason!: string;
  @IsOptional() @IsIn(GIVING_PURPOSES) purpose?: string;
  @IsOptional() @IsString() @MaxLength(40) purposeRefId?: string;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
  @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(MIN_GIFT) @Max(MAX_GIFT) amount?: number;
  @IsOptional() @IsDateString() givenOn?: string;
}

export class MyGivingQuery {
  @IsOptional() @IsIn(['PENDING_VERIFICATION', 'VERIFIED', 'CORRECTION_REQUESTED', 'REJECTED']) status?: string;
  @IsOptional() @Matches(/^\d{4}$/) year?: string;
}

export class AdminGivingQuery extends PaginationQuery {
  @IsOptional() @IsIn(['PENDING_VERIFICATION', 'VERIFIED', 'CORRECTION_REQUESTED', 'REJECTED']) status?: string;
  @IsOptional() @IsIn(['ELECTRONIC', 'MANUAL']) source?: string;
  @IsOptional() @IsDateString() from?: string;
  @IsOptional() @IsDateString() to?: string;
  @IsOptional() @IsString() @MaxLength(100) search?: string;
}

export class VerifyParam {
  @IsString() @MaxLength(80) reference!: string;
}

export class IdParam {
  @IsString() @MaxLength(40) id!: string;
}

