import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../auth/entities/user.entity';
import { AIService } from './ai.service';
import { AIController } from './ai.controller';
import { ClustersModule } from '../clusters/clusters.module';

@Module({
  imports: [ClustersModule, TypeOrmModule.forFeature([User])],
  controllers: [AIController],
  providers: [AIService],
})
export class AIModule {}
