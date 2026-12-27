package com.tech.ares.config;

import com.tech.ares.repository.FindingRepository;
import com.tech.ares.repository.FixRepository;
import com.tech.ares.repository.ScanRepository;
import com.tech.ares.repository.ServerRepository;
import com.tech.ares.security.ServerAccessFilter;
import com.tech.ares.security.ServerAccessTokenService;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

@Configuration
public class SecurityConfig {

    @Bean
    UserDetailsService userDetailsService() {
        return username -> {
            throw new UsernameNotFoundException("Ares does not use local user accounts");
        };
    }

    @Bean
    ServerAccessFilter serverAccessFilter(ServerRepository serverRepository,
                                          ScanRepository scanRepository,
                                          FindingRepository findingRepository,
                                          FixRepository fixRepository,
                                          ServerAccessTokenService tokenService) {
        return new ServerAccessFilter(serverRepository, scanRepository, findingRepository,
                fixRepository, tokenService);
    }

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http, ServerAccessFilter serverAccessFilter) throws Exception {
        return http
                .csrf(csrf -> csrf.ignoringRequestMatchers("/api/**"))
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .formLogin(AbstractHttpConfigurer::disable)
                .httpBasic(AbstractHttpConfigurer::disable)
                .exceptionHandling(exceptions -> exceptions
                        .authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)))
                .authorizeHttpRequests(authorize -> authorize
                        .requestMatchers(HttpMethod.POST, "/api/v1/servers").permitAll()
                        .anyRequest().authenticated())
                .addFilterBefore(serverAccessFilter, UsernamePasswordAuthenticationFilter.class)
                .build();
    }
}