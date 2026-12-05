# Stage 1: Build Spring Boot application
FROM maven:3.9-eclipse-temurin-21 AS build

WORKDIR /app

COPY pom.xml .
RUN mvn -B dependency:go-offline

COPY src ./src
RUN mvn -B -DskipTests package

# Stage 2: Run application
FROM eclipse-temurin:21-jre-jammy

WORKDIR /app

COPY --from=build /app/target/study-room-backend-0.0.1-SNAPSHOT.jar app.jar

RUN groupadd --system focoya && useradd --system --gid focoya focoya
USER focoya

EXPOSE 10000

ENTRYPOINT ["java", "-jar", "app.jar"]
