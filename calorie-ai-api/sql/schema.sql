-- CalorieAI Relational Database Schema (Microsoft SQL Server)
-- Run against database: CalorieAI

IF NOT EXISTS (SELECT name FROM sys.databases WHERE name = N'CalorieAI')
BEGIN
    CREATE DATABASE CalorieAI;
END
GO

USE CalorieAI;
GO

-- 1. Users
IF OBJECT_ID('dbo.Users', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Users (
        Id              INT IDENTITY(1,1) PRIMARY KEY,
        FullName        NVARCHAR(100) NOT NULL,
        Email           NVARCHAR(150) NOT NULL UNIQUE,
        PasswordHash    NVARCHAR(255) NOT NULL,
        Age             INT NULL,
        Gender          NVARCHAR(20) NULL CHECK (Gender IN ('male', 'female', 'other')),
        HeightCm        DECIMAL(5,2) NULL,
        WeightKg        DECIMAL(5,2) NULL,
        ActivityLevel   NVARCHAR(30) NULL DEFAULT 'moderate'
                        CHECK (ActivityLevel IN ('sedentary', 'light', 'moderate', 'active', 'very_active')),
        IsPrivate       BIT NOT NULL DEFAULT 0,
        CreatedAt       DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt       DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
END
GO

-- 2. UserGoals
IF OBJECT_ID('dbo.UserGoals', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.UserGoals (
        Id              INT IDENTITY(1,1) PRIMARY KEY,
        UserId          INT NOT NULL,
        DailyCalories   INT NOT NULL DEFAULT 2000,
        ProteinGrams    DECIMAL(6,2) NOT NULL DEFAULT 120,
        CarbsGrams      DECIMAL(6,2) NOT NULL DEFAULT 220,
        FatGrams        DECIMAL(6,2) NOT NULL DEFAULT 65,
        GoalType        NVARCHAR(30) NOT NULL DEFAULT 'maintain'
                        CHECK (GoalType IN ('lose', 'maintain', 'gain')),
        IsActive        BIT NOT NULL DEFAULT 1,
        EffectiveFrom   DATE NOT NULL DEFAULT CAST(SYSUTCDATETIME() AS DATE),
        CreatedAt       DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_UserGoals_Users FOREIGN KEY (UserId) REFERENCES dbo.Users(Id) ON DELETE CASCADE
    );
END
GO

-- 3. FoodItems (Nutrition reference database, values per 100g)
IF OBJECT_ID('dbo.FoodItems', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.FoodItems (
        Id              INT IDENTITY(1,1) PRIMARY KEY,
        NameTr          NVARCHAR(150) NOT NULL,
        NameEn          NVARCHAR(150) NOT NULL,
        Aliases         NVARCHAR(400) NULL,
        Category        NVARCHAR(60) NOT NULL,
        CaloriesPer100g DECIMAL(7,2) NOT NULL,
        ProteinPer100g  DECIMAL(6,2) NOT NULL,
        CarbsPer100g    DECIMAL(6,2) NOT NULL,
        FatPer100g      DECIMAL(6,2) NOT NULL,
        FiberPer100g    DECIMAL(6,2) NOT NULL DEFAULT 0,
        DefaultPortionG DECIMAL(6,2) NOT NULL DEFAULT 100,
        PortionUnit     NVARCHAR(40) NOT NULL DEFAULT N'porsiyon',
        IsVerified      BIT NOT NULL DEFAULT 1,
        CreatedAt       DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_FoodItems_NameTr ON dbo.FoodItems(NameTr);
    CREATE INDEX IX_FoodItems_NameEn ON dbo.FoodItems(NameEn);
END
GO

-- 4. FoodImages (Metadata only; binaries stored safely on filesystem/object storage)
IF OBJECT_ID('dbo.FoodImages', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.FoodImages (
        Id              INT IDENTITY(1,1) PRIMARY KEY,
        UserId          INT NOT NULL,
        FileName        NVARCHAR(255) NOT NULL,
        OriginalName    NVARCHAR(255) NULL,
        MimeType        NVARCHAR(80) NOT NULL,
        FileSizeBytes   INT NOT NULL,
        StoragePath     NVARCHAR(500) NOT NULL,
        AiProvider      NVARCHAR(40) NULL,
        AiRawResponse   NVARCHAR(MAX) NULL,
        CreatedAt       DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_FoodImages_Users FOREIGN KEY (UserId) REFERENCES dbo.Users(Id) ON DELETE CASCADE
    );
END
GO

-- 5. Meals
IF OBJECT_ID('dbo.Meals', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Meals (
        Id              INT IDENTITY(1,1) PRIMARY KEY,
        UserId          INT NOT NULL,
        FoodImageId     INT NULL,
        MealType        NVARCHAR(30) NOT NULL
                        CHECK (MealType IN ('breakfast', 'lunch', 'dinner', 'snack')),
        MealDate        DATE NOT NULL DEFAULT CAST(SYSUTCDATETIME() AS DATE),
        Notes           NVARCHAR(500) NULL,
        TotalCalories   DECIMAL(8,2) NOT NULL DEFAULT 0,
        TotalProtein    DECIMAL(7,2) NOT NULL DEFAULT 0,
        TotalCarbs      DECIMAL(7,2) NOT NULL DEFAULT 0,
        TotalFat        DECIMAL(7,2) NOT NULL DEFAULT 0,
        CreatedAt       DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt       DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_Meals_Users FOREIGN KEY (UserId) REFERENCES dbo.Users(Id) ON DELETE CASCADE,
        CONSTRAINT FK_Meals_FoodImages FOREIGN KEY (FoodImageId) REFERENCES dbo.FoodImages(Id) ON DELETE NO ACTION
    );
    CREATE INDEX IX_Meals_UserDate ON dbo.Meals(UserId, MealDate DESC);
END
GO

-- 6. MealItems
IF OBJECT_ID('dbo.MealItems', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.MealItems (
        Id              INT IDENTITY(1,1) PRIMARY KEY,
        MealId          INT NOT NULL,
        FoodItemId      INT NULL,
        FoodName        NVARCHAR(150) NOT NULL,
        PortionGrams    DECIMAL(7,2) NOT NULL,
        Calories        DECIMAL(8,2) NOT NULL,
        Protein         DECIMAL(7,2) NOT NULL,
        Carbs           DECIMAL(7,2) NOT NULL,
        Fat             DECIMAL(7,2) NOT NULL,
        Confidence      DECIMAL(4,3) NULL,
        Source          NVARCHAR(20) NOT NULL DEFAULT 'database'
                        CHECK (Source IN ('database', 'ai_estimate', 'manual')),
        CreatedAt       DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_MealItems_Meals FOREIGN KEY (MealId) REFERENCES dbo.Meals(Id) ON DELETE CASCADE,
        CONSTRAINT FK_MealItems_FoodItems FOREIGN KEY (FoodItemId) REFERENCES dbo.FoodItems(Id) ON DELETE SET NULL
    );
    CREATE INDEX IX_MealItems_MealId ON dbo.MealItems(MealId);
END
GO

-- 7. WaterLogs
IF OBJECT_ID('dbo.WaterLogs', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.WaterLogs (
        Id          INT IDENTITY(1,1) PRIMARY KEY,
        UserId      INT NOT NULL,
        LogDate     DATE NOT NULL DEFAULT CAST(SYSUTCDATETIME() AS DATE),
        AmountMl    INT NOT NULL,
        CreatedAt   DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_WaterLogs_Users FOREIGN KEY (UserId) REFERENCES dbo.Users(Id) ON DELETE CASCADE
    );
    CREATE INDEX IX_WaterLogs_UserDate ON dbo.WaterLogs(UserId, LogDate DESC);
END
GO

-- 8. WeightLogs
IF OBJECT_ID('dbo.WeightLogs', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.WeightLogs (
        Id          INT IDENTITY(1,1) PRIMARY KEY,
        UserId      INT NOT NULL,
        LogDate     DATE NOT NULL DEFAULT CAST(SYSUTCDATETIME() AS DATE),
        WeightKg    DECIMAL(5,2) NOT NULL,
        CreatedAt   DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_WeightLogs_Users FOREIGN KEY (UserId) REFERENCES dbo.Users(Id) ON DELETE CASCADE
    );
    CREATE INDEX IX_WeightLogs_UserDate ON dbo.WeightLogs(UserId, LogDate DESC);
END
GO
