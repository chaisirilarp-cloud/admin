-- CreateEnum
CREATE TYPE "AssetStatus" AS ENUM ('DRAFT', 'ACTIVE', 'IN_TRANSFER', 'PENDING_DISPOSAL', 'UNDER_REPAIR', 'LOST', 'DISPOSED', 'WRITTEN_OFF', 'REJECTED');

-- CreateEnum
CREATE TYPE "DocStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "DocType" AS ENUM ('ASSET_CREATE', 'ASSET_TRANSFER', 'ASSET_DISPOSAL');

-- CreateEnum
CREATE TYPE "DisposalType" AS ENUM ('SALE', 'WRITE_OFF', 'DONATION', 'SCRAP');

-- CreateEnum
CREATE TYPE "ApprovalAction" AS ENUM ('SUBMIT', 'APPROVE', 'REJECT', 'CANCEL');

-- CreateEnum
CREATE TYPE "ApproverScope" AS ENUM ('ANY', 'DEST_DEPARTMENT', 'ASSET_DEPARTMENT');

-- CreateEnum
CREATE TYPE "MovementType" AS ENUM ('CREATE', 'TRANSFER', 'STATUS_CHANGE', 'DISPOSAL', 'WRITE_OFF', 'COUNT_ADJUST');

-- CreateEnum
CREATE TYPE "CountStatus" AS ENUM ('OPEN', 'CLOSED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CountResult" AS ENUM ('PENDING', 'FOUND', 'FOUND_DAMAGED', 'NOT_FOUND', 'WRONG_LOCATION');

-- CreateTable
CREATE TABLE "company" (
    "id" SERIAL NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "taxId" VARCHAR(20),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "company_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "business_unit" (
    "id" SERIAL NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "companyId" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "business_unit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "department" (
    "id" SERIAL NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "businessUnitId" INTEGER,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "department_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cost_center" (
    "id" SERIAL NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "departmentId" INTEGER,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cost_center_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "location" (
    "id" SERIAL NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "building" VARCHAR(100),
    "floor" VARCHAR(50),
    "room" VARCHAR(50),
    "address" VARCHAR(500),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "location_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "depreciation_method" (
    "id" SERIAL NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" VARCHAR(500),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "depreciation_method_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asset_class" (
    "id" SERIAL NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "glAccount" VARCHAR(30),
    "defaultUsefulLife" INTEGER NOT NULL DEFAULT 60,
    "defaultDepMethodId" INTEGER,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "asset_class_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asset_category" (
    "id" SERIAL NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "classId" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "asset_category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role" (
    "id" SERIAL NOT NULL,
    "code" VARCHAR(30) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" VARCHAR(500),
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permission" (
    "id" SERIAL NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "module" VARCHAR(50) NOT NULL,

    CONSTRAINT "permission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_permission" (
    "roleId" INTEGER NOT NULL,
    "permissionId" INTEGER NOT NULL,

    CONSTRAINT "role_permission_pkey" PRIMARY KEY ("roleId","permissionId")
);

-- CreateTable
CREATE TABLE "app_user" (
    "id" SERIAL NOT NULL,
    "username" VARCHAR(50) NOT NULL,
    "passwordHash" VARCHAR(100) NOT NULL,
    "fullName" VARCHAR(200) NOT NULL,
    "email" VARCHAR(200),
    "roleId" INTEGER NOT NULL,
    "departmentId" INTEGER,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "app_user_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_matrix" (
    "id" SERIAL NOT NULL,
    "docType" "DocType" NOT NULL,
    "stepNo" INTEGER NOT NULL,
    "stepName" VARCHAR(100) NOT NULL,
    "roleId" INTEGER NOT NULL,
    "scope" "ApproverScope" NOT NULL DEFAULT 'ANY',
    "minAmount" DECIMAL(18,2),
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "approval_matrix_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asset_master" (
    "id" SERIAL NOT NULL,
    "assetNo" VARCHAR(30) NOT NULL,
    "name" VARCHAR(300) NOT NULL,
    "description" TEXT,
    "classId" INTEGER NOT NULL,
    "categoryId" INTEGER,
    "companyId" INTEGER NOT NULL,
    "departmentId" INTEGER NOT NULL,
    "costCenterId" INTEGER NOT NULL,
    "locationId" INTEGER NOT NULL,
    "custodianId" INTEGER,
    "acquisitionDate" DATE NOT NULL,
    "cost" DECIMAL(18,2) NOT NULL,
    "salvageValue" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "usefulLifeMonths" INTEGER NOT NULL,
    "depMethodId" INTEGER NOT NULL,
    "inventoryNo" VARCHAR(50),
    "serialNo" VARCHAR(100),
    "brand" VARCHAR(100),
    "model" VARCHAR(100),
    "imageAttachmentId" INTEGER,
    "status" "AssetStatus" NOT NULL DEFAULT 'DRAFT',
    "statusBeforeLock" "AssetStatus",
    "createStatus" "DocStatus" NOT NULL DEFAULT 'PENDING',
    "createStep" INTEGER NOT NULL DEFAULT 1,
    "disposedAt" DATE,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdById" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "asset_master_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asset_transfer" (
    "id" SERIAL NOT NULL,
    "docNo" VARCHAR(30) NOT NULL,
    "assetId" INTEGER NOT NULL,
    "requestedById" INTEGER NOT NULL,
    "requestDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effectiveDate" DATE NOT NULL,
    "fromDepartmentId" INTEGER NOT NULL,
    "fromCostCenterId" INTEGER NOT NULL,
    "fromLocationId" INTEGER NOT NULL,
    "fromCustodianId" INTEGER,
    "toDepartmentId" INTEGER NOT NULL,
    "toCostCenterId" INTEGER NOT NULL,
    "toLocationId" INTEGER NOT NULL,
    "toCustodianId" INTEGER,
    "reason" TEXT NOT NULL,
    "status" "DocStatus" NOT NULL DEFAULT 'PENDING',
    "currentStep" INTEGER NOT NULL DEFAULT 1,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "asset_transfer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asset_disposal" (
    "id" SERIAL NOT NULL,
    "docNo" VARCHAR(30) NOT NULL,
    "assetId" INTEGER NOT NULL,
    "disposalType" "DisposalType" NOT NULL,
    "requestedById" INTEGER NOT NULL,
    "requestDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "disposalDate" DATE NOT NULL,
    "cost" DECIMAL(18,2) NOT NULL,
    "accumDep" DECIMAL(18,2) NOT NULL,
    "bookValue" DECIMAL(18,2) NOT NULL,
    "saleAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "gainLoss" DECIMAL(18,2) NOT NULL,
    "buyer" VARCHAR(200),
    "reason" TEXT NOT NULL,
    "status" "DocStatus" NOT NULL DEFAULT 'PENDING',
    "currentStep" INTEGER NOT NULL DEFAULT 1,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "asset_disposal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asset_movement" (
    "id" SERIAL NOT NULL,
    "assetId" INTEGER NOT NULL,
    "movementType" "MovementType" NOT NULL,
    "movementDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "refDocType" VARCHAR(30),
    "refDocNo" VARCHAR(30),
    "fromStatus" "AssetStatus",
    "toStatus" "AssetStatus",
    "fromDepartmentId" INTEGER,
    "toDepartmentId" INTEGER,
    "fromLocationId" INTEGER,
    "toLocationId" INTEGER,
    "fromCostCenterId" INTEGER,
    "toCostCenterId" INTEGER,
    "fromCustodianId" INTEGER,
    "toCustodianId" INTEGER,
    "amount" DECIMAL(18,2),
    "remark" TEXT,
    "createdById" INTEGER NOT NULL,

    CONSTRAINT "asset_movement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "physical_count_header" (
    "id" SERIAL NOT NULL,
    "docNo" VARCHAR(30) NOT NULL,
    "roundName" VARCHAR(100) NOT NULL,
    "fiscalYear" INTEGER NOT NULL,
    "locationId" INTEGER NOT NULL,
    "countDate" DATE NOT NULL,
    "status" "CountStatus" NOT NULL DEFAULT 'OPEN',
    "remark" TEXT,
    "createdById" INTEGER NOT NULL,
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "physical_count_header_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "physical_count_detail" (
    "id" SERIAL NOT NULL,
    "headerId" INTEGER NOT NULL,
    "assetId" INTEGER NOT NULL,
    "expected" BOOLEAN NOT NULL,
    "bookLocationId" INTEGER NOT NULL,
    "result" "CountResult" NOT NULL DEFAULT 'PENDING',
    "scannedAt" TIMESTAMP(3),
    "scannedById" INTEGER,
    "position" VARCHAR(200),
    "remark" TEXT,
    "imageAttachmentId" INTEGER,

    CONSTRAINT "physical_count_detail_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_history" (
    "id" SERIAL NOT NULL,
    "docType" "DocType" NOT NULL,
    "docId" INTEGER NOT NULL,
    "docNo" VARCHAR(30) NOT NULL,
    "stepNo" INTEGER NOT NULL,
    "stepName" VARCHAR(100) NOT NULL,
    "action" "ApprovalAction" NOT NULL,
    "comment" TEXT,
    "actorId" INTEGER NOT NULL,
    "actedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "approval_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attachment" (
    "id" SERIAL NOT NULL,
    "entityType" VARCHAR(30) NOT NULL,
    "entityId" INTEGER NOT NULL,
    "fileName" VARCHAR(300) NOT NULL,
    "storedName" VARCHAR(100) NOT NULL,
    "mimeType" VARCHAR(100) NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "sha256" VARCHAR(64) NOT NULL,
    "uploadedById" INTEGER NOT NULL,
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "attachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_log" (
    "id" BIGSERIAL NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" INTEGER,
    "action" VARCHAR(50) NOT NULL,
    "entityType" VARCHAR(50) NOT NULL,
    "entityId" VARCHAR(50),
    "summary" VARCHAR(500),
    "before" JSONB,
    "after" JSONB,
    "ipAddress" VARCHAR(64),

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "doc_sequence" (
    "key" VARCHAR(40) NOT NULL,
    "lastNo" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "doc_sequence_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "system_setting" (
    "key" VARCHAR(50) NOT NULL,
    "value" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "system_setting_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "company_code_key" ON "company"("code");

-- CreateIndex
CREATE UNIQUE INDEX "business_unit_code_key" ON "business_unit"("code");

-- CreateIndex
CREATE UNIQUE INDEX "department_code_key" ON "department"("code");

-- CreateIndex
CREATE UNIQUE INDEX "cost_center_code_key" ON "cost_center"("code");

-- CreateIndex
CREATE UNIQUE INDEX "location_code_key" ON "location"("code");

-- CreateIndex
CREATE UNIQUE INDEX "depreciation_method_code_key" ON "depreciation_method"("code");

-- CreateIndex
CREATE UNIQUE INDEX "asset_class_code_key" ON "asset_class"("code");

-- CreateIndex
CREATE UNIQUE INDEX "asset_category_code_key" ON "asset_category"("code");

-- CreateIndex
CREATE UNIQUE INDEX "role_code_key" ON "role"("code");

-- CreateIndex
CREATE UNIQUE INDEX "permission_code_key" ON "permission"("code");

-- CreateIndex
CREATE UNIQUE INDEX "app_user_username_key" ON "app_user"("username");

-- CreateIndex
CREATE UNIQUE INDEX "app_user_email_key" ON "app_user"("email");

-- CreateIndex
CREATE UNIQUE INDEX "approval_matrix_docType_stepNo_key" ON "approval_matrix"("docType", "stepNo");

-- CreateIndex
CREATE UNIQUE INDEX "asset_master_assetNo_key" ON "asset_master"("assetNo");

-- CreateIndex
CREATE UNIQUE INDEX "asset_master_inventoryNo_key" ON "asset_master"("inventoryNo");

-- CreateIndex
CREATE INDEX "asset_master_status_idx" ON "asset_master"("status");

-- CreateIndex
CREATE INDEX "asset_master_departmentId_idx" ON "asset_master"("departmentId");

-- CreateIndex
CREATE INDEX "asset_master_locationId_idx" ON "asset_master"("locationId");

-- CreateIndex
CREATE INDEX "asset_master_classId_idx" ON "asset_master"("classId");

-- CreateIndex
CREATE UNIQUE INDEX "asset_master_companyId_serialNo_key" ON "asset_master"("companyId", "serialNo");

-- CreateIndex
CREATE UNIQUE INDEX "asset_transfer_docNo_key" ON "asset_transfer"("docNo");

-- CreateIndex
CREATE INDEX "asset_transfer_status_idx" ON "asset_transfer"("status");

-- CreateIndex
CREATE INDEX "asset_transfer_assetId_idx" ON "asset_transfer"("assetId");

-- CreateIndex
CREATE UNIQUE INDEX "asset_disposal_docNo_key" ON "asset_disposal"("docNo");

-- CreateIndex
CREATE INDEX "asset_disposal_status_idx" ON "asset_disposal"("status");

-- CreateIndex
CREATE INDEX "asset_disposal_assetId_idx" ON "asset_disposal"("assetId");

-- CreateIndex
CREATE INDEX "asset_movement_assetId_idx" ON "asset_movement"("assetId");

-- CreateIndex
CREATE INDEX "asset_movement_movementDate_idx" ON "asset_movement"("movementDate");

-- CreateIndex
CREATE UNIQUE INDEX "physical_count_header_docNo_key" ON "physical_count_header"("docNo");

-- CreateIndex
CREATE INDEX "physical_count_header_fiscalYear_idx" ON "physical_count_header"("fiscalYear");

-- CreateIndex
CREATE UNIQUE INDEX "physical_count_detail_headerId_assetId_key" ON "physical_count_detail"("headerId", "assetId");

-- CreateIndex
CREATE INDEX "approval_history_docType_docId_idx" ON "approval_history"("docType", "docId");

-- CreateIndex
CREATE UNIQUE INDEX "attachment_storedName_key" ON "attachment"("storedName");

-- CreateIndex
CREATE INDEX "attachment_entityType_entityId_idx" ON "attachment"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "audit_log_entityType_entityId_idx" ON "audit_log"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "audit_log_occurredAt_idx" ON "audit_log"("occurredAt");

-- CreateIndex
CREATE INDEX "audit_log_userId_idx" ON "audit_log"("userId");

-- AddForeignKey
ALTER TABLE "business_unit" ADD CONSTRAINT "business_unit_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "department" ADD CONSTRAINT "department_businessUnitId_fkey" FOREIGN KEY ("businessUnitId") REFERENCES "business_unit"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cost_center" ADD CONSTRAINT "cost_center_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_class" ADD CONSTRAINT "asset_class_defaultDepMethodId_fkey" FOREIGN KEY ("defaultDepMethodId") REFERENCES "depreciation_method"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_category" ADD CONSTRAINT "asset_category_classId_fkey" FOREIGN KEY ("classId") REFERENCES "asset_class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permission" ADD CONSTRAINT "role_permission_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "role"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permission" ADD CONSTRAINT "role_permission_permissionId_fkey" FOREIGN KEY ("permissionId") REFERENCES "permission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app_user" ADD CONSTRAINT "app_user_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "role"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app_user" ADD CONSTRAINT "app_user_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_matrix" ADD CONSTRAINT "approval_matrix_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "role"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_master" ADD CONSTRAINT "asset_master_classId_fkey" FOREIGN KEY ("classId") REFERENCES "asset_class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_master" ADD CONSTRAINT "asset_master_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "asset_category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_master" ADD CONSTRAINT "asset_master_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_master" ADD CONSTRAINT "asset_master_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_master" ADD CONSTRAINT "asset_master_costCenterId_fkey" FOREIGN KEY ("costCenterId") REFERENCES "cost_center"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_master" ADD CONSTRAINT "asset_master_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "location"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_master" ADD CONSTRAINT "asset_master_custodianId_fkey" FOREIGN KEY ("custodianId") REFERENCES "app_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_master" ADD CONSTRAINT "asset_master_depMethodId_fkey" FOREIGN KEY ("depMethodId") REFERENCES "depreciation_method"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_master" ADD CONSTRAINT "asset_master_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "app_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_transfer" ADD CONSTRAINT "asset_transfer_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "asset_master"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_transfer" ADD CONSTRAINT "asset_transfer_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "app_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_transfer" ADD CONSTRAINT "asset_transfer_toCustodianId_fkey" FOREIGN KEY ("toCustodianId") REFERENCES "app_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_disposal" ADD CONSTRAINT "asset_disposal_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "asset_master"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_disposal" ADD CONSTRAINT "asset_disposal_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "app_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_movement" ADD CONSTRAINT "asset_movement_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "asset_master"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_movement" ADD CONSTRAINT "asset_movement_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "app_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "physical_count_header" ADD CONSTRAINT "physical_count_header_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "location"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "physical_count_header" ADD CONSTRAINT "physical_count_header_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "app_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "physical_count_detail" ADD CONSTRAINT "physical_count_detail_headerId_fkey" FOREIGN KEY ("headerId") REFERENCES "physical_count_header"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "physical_count_detail" ADD CONSTRAINT "physical_count_detail_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "asset_master"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "physical_count_detail" ADD CONSTRAINT "physical_count_detail_scannedById_fkey" FOREIGN KEY ("scannedById") REFERENCES "app_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_history" ADD CONSTRAINT "approval_history_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "app_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attachment" ADD CONSTRAINT "attachment_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "app_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_userId_fkey" FOREIGN KEY ("userId") REFERENCES "app_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
