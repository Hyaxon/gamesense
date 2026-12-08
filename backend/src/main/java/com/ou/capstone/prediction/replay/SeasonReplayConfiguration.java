package com.ou.capstone.prediction.replay;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;

/** Registers the season replay settings. */
@Configuration
@EnableConfigurationProperties(SeasonReplayProperties.class)
public class SeasonReplayConfiguration {}
