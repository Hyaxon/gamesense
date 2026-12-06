package com.ou.capstone.controller;

import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** Tells the frontend whether the app is running on fixed demo data. */
@RestController
public class ModeController {

  private final boolean demo;

  public ModeController(@Value("${gamesense.demo.enabled:false}") boolean demo) {
    this.demo = demo;
  }

  // example usage: GET /api/mode
  @GetMapping("/api/mode")
  public Map<String, Boolean> mode() {
    return Map.of("demo", demo);
  }
}
