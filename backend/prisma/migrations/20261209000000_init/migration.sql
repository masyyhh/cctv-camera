-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'EMPLOYEE');

-- CreateEnum
CREATE TYPE "CameraStatus" AS ENUM ('ONLINE', 'OFFLINE', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "RtspTransport" AS ENUM ('tcp', 'udp');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "entra_object_id" TEXT,
    "email" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'EMPLOYEE',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_login_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "properties" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "properties_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "nvrs" (
    "id" TEXT NOT NULL,
    "property_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "model" TEXT NOT NULL DEFAULT 'Hikvision DS-7600 Series',
    "host" TEXT NOT NULL,
    "rtsp_port" INTEGER NOT NULL DEFAULT 554,
    "http_port" INTEGER NOT NULL DEFAULT 80,
    "username_env_key" TEXT NOT NULL,
    "password_env_key" TEXT NOT NULL,
    "rtsp_transport" "RtspTransport" NOT NULL DEFAULT 'tcp',
    "is_online" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "nvrs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cameras" (
    "id" TEXT NOT NULL,
    "property_id" TEXT NOT NULL,
    "nvr_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "channel_number" INTEGER NOT NULL,
    "stream_type" TEXT NOT NULL DEFAULT 'sub',
    "stream_identifier" TEXT NOT NULL,
    "rtsp_path_template" TEXT NOT NULL DEFAULT '/Streaming/Channels/{channel}02',
    "status" "CameraStatus" NOT NULL DEFAULT 'UNKNOWN',
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "last_checked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cameras_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_property_permissions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "property_id" TEXT NOT NULL,
    "assigned_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_property_permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL,
    "actor_user_id" TEXT,
    "actor_email" TEXT,
    "action" TEXT NOT NULL,
    "target_type" TEXT,
    "target_id" TEXT,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_entra_object_id_key" ON "users"("entra_object_id");
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
CREATE INDEX "users_email_idx" ON "users"("email");
CREATE INDEX "users_entra_object_id_idx" ON "users"("entra_object_id");
CREATE INDEX "users_role_is_active_idx" ON "users"("role", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "properties_code_key" ON "properties"("code");
CREATE INDEX "properties_is_active_idx" ON "properties"("is_active");

-- CreateIndex
CREATE UNIQUE INDEX "nvrs_property_id_key" ON "nvrs"("property_id");
CREATE INDEX "nvrs_property_id_idx" ON "nvrs"("property_id");

-- CreateIndex
CREATE UNIQUE INDEX "cameras_stream_identifier_key" ON "cameras"("stream_identifier");
CREATE UNIQUE INDEX "cameras_nvr_id_channel_number_key" ON "cameras"("nvr_id", "channel_number");
CREATE INDEX "cameras_property_id_idx" ON "cameras"("property_id");
CREATE INDEX "cameras_nvr_id_idx" ON "cameras"("nvr_id");
CREATE INDEX "cameras_stream_identifier_idx" ON "cameras"("stream_identifier");

-- CreateIndex
CREATE UNIQUE INDEX "user_property_permissions_user_id_property_id_key" ON "user_property_permissions"("user_id", "property_id");
CREATE INDEX "user_property_permissions_user_id_idx" ON "user_property_permissions"("user_id");
CREATE INDEX "user_property_permissions_property_id_idx" ON "user_property_permissions"("property_id");

-- CreateIndex
CREATE INDEX "audit_logs_actor_user_id_idx" ON "audit_logs"("actor_user_id");
CREATE INDEX "audit_logs_action_idx" ON "audit_logs"("action");
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at");

-- AddForeignKey
ALTER TABLE "nvrs" ADD CONSTRAINT "nvrs_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cameras" ADD CONSTRAINT "cameras_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "cameras" ADD CONSTRAINT "cameras_nvr_id_fkey" FOREIGN KEY ("nvr_id") REFERENCES "nvrs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_property_permissions" ADD CONSTRAINT "user_property_permissions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_property_permissions" ADD CONSTRAINT "user_property_permissions_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_property_permissions" ADD CONSTRAINT "user_property_permissions_assigned_by_id_fkey" FOREIGN KEY ("assigned_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
