package com.ou.capstone.controller;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;

import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class ModeControllerTest {

  @Test
  void reportsDemoMode() throws Exception {
    MockMvcBuilders.standaloneSetup(new ModeController(true))
        .build()
        .perform(get("/api/mode"))
        .andExpect(jsonPath("$.demo").value(true));
  }

  @Test
  void reportsLiveMode() throws Exception {
    MockMvcBuilders.standaloneSetup(new ModeController(false))
        .build()
        .perform(get("/api/mode"))
        .andExpect(jsonPath("$.demo").value(false));
  }
}
