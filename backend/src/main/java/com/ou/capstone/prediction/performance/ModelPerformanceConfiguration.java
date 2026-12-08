package com.ou.capstone.prediction.performance;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;

/** Registers the accuracy label settings. */
@Configuration
@EnableConfigurationProperties(ModelPerformanceProperties.class)
public class ModelPerformanceConfiguration {}
