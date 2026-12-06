package com.ou.capstone;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Supplies the clock the app uses. Demo mode sets a reference time so games stay put. */
@Configuration
public class ClockConfiguration {

  @Bean
  Clock clock(@Value("${gamesense.demo.reference-time:}") String referenceTime) {
    return referenceTime.isBlank()
        ? Clock.systemUTC()
        : Clock.fixed(Instant.parse(referenceTime), ZoneOffset.UTC);
  }
}
