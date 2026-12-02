import { IsEmail, IsOptional, IsString, Length } from 'class-validator';

export class VerifyEmailDto {
  @IsString()
  @Length(1, 2000)
  token: string;
}

export class ResendVerificationDto {
  @IsEmail()
  email: string;
}

/** An authenticator code (6 digits) or a recovery code (xxxx-xxxx). */
export class TwoFactorCodeDto {
  @IsString()
  @Length(6, 20)
  code: string;
}

export class TwoFactorLoginDto extends TwoFactorCodeDto {
  /** From the login response; the Google flow sends it as a cookie instead. */
  @IsOptional()
  @IsString()
  @Length(1, 2000)
  mfa_token?: string;
}
