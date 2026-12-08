# Build from the repository root: docker build -f backend/Dockerfile .
# The root is needed because the Maven build packages ../data/historical.
FROM eclipse-temurin:17-jdk AS build
# Without unzip, the Maven wrapper downloads the .tar.gz but checks it against the .zip
# checksum in maven-wrapper.properties, so the build fails validation.
RUN apt-get update \
    && apt-get install -y --no-install-recommends unzip \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /src
COPY backend/ backend/
COPY data/ data/
WORKDIR /src/backend
RUN ./mvnw --batch-mode -DskipTests package

FROM eclipse-temurin:17-jre
RUN apt-get update \
    && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /src/backend/target/backend-0.1.0.jar app.jar
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --start-period=90s --retries=5 \
  CMD curl -fs http://127.0.0.1:8080/health || exit 1
ENTRYPOINT ["java", "-jar", "app.jar"]
